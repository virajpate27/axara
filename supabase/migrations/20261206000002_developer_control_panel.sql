-- ============================================================================
-- Developer Control Panel backend
-- Everything here is enforced by Postgres (RLS / triggers / SECURITY DEFINER
-- functions that check the caller's role). Hiding UI buttons is NOT relied on.
-- ============================================================================

-- ---------- helpers ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_developer()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'developer'::app_role)
$$;
REVOKE ALL ON FUNCTION public.is_developer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_developer() TO authenticated;

-- ---------- 1. close the privilege-escalation hole on user_roles -------------
-- Old policy let ANY admin write ANY role (incl. developer) because it had no
-- WITH CHECK. Admins keep their existing powers over student/admin roles only.
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Admins manage non-developer roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND role <> 'developer')
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND role <> 'developer');

CREATE POLICY "Developers manage all roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_developer()) WITH CHECK (public.is_developer());

-- Defence in depth: even if a policy is ever loosened, touching developer
-- rows requires a developer (or a direct DB/service-role session, where
-- auth.uid() is NULL), and the last developer can never be removed.
CREATE OR REPLACE FUNCTION public.guard_developer_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_developer() THEN
    IF (TG_OP <> 'DELETE' AND NEW.role = 'developer') OR (TG_OP <> 'INSERT' AND OLD.role = 'developer') THEN
      RAISE EXCEPTION 'Only developers can change developer roles' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP IN ('DELETE','UPDATE') AND OLD.role = 'developer'
     AND (TG_OP = 'DELETE' OR NEW.role <> 'developer' OR NEW.user_id <> OLD.user_id) THEN
    IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'developer' AND id <> OLD.id) THEN
      RAISE EXCEPTION 'Cannot remove the last developer' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS guard_developer_role_trg ON public.user_roles;
CREATE TRIGGER guard_developer_role_trg BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_developer_role();

-- A developer is always also an admin, so every existing admin RLS policy,
-- storage policy and edge-function admin check keeps working unchanged.
CREATE OR REPLACE FUNCTION public.developer_implies_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.user_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS developer_implies_admin_trg ON public.user_roles;
CREATE TRIGGER developer_implies_admin_trg AFTER INSERT ON public.user_roles
  FOR EACH ROW WHEN (NEW.role = 'developer') EXECUTE FUNCTION public.developer_implies_admin();

-- ---------- 2. student role at signup (client-side insert was blocked by RLS) -
CREATE OR REPLACE FUNCTION public.assign_default_student_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'student') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS on_auth_user_created_assign_role ON auth.users;
CREATE TRIGGER on_auth_user_created_assign_role AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.assign_default_student_role();

-- ---------- 3. audit log (append-only) --------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id   uuid,                       -- NULL = direct DB / service role
  action     text NOT NULL,
  target_type text NOT NULL,
  target_id  text,
  details    jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON public.audit_log (created_at DESC);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Developers read audit log" ON public.audit_log FOR SELECT TO authenticated USING (public.is_developer());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_log FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.write_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o jsonb; n jsonb; tid text;
BEGIN
  o := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  n := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  tid := COALESCE(n ->> TG_ARGV[0], o ->> TG_ARGV[0]);
  IF TG_TABLE_NAME = 'site_settings' THEN   -- never copy private values into the log
    IF o IS NOT NULL AND (o ->> 'is_public')::boolean = false THEN o := o || '{"value":"[private]"}'; END IF;
    IF n IS NOT NULL AND (n ->> 'is_public')::boolean = false THEN n := n || '{"value":"[private]"}'; END IF;
  END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, tid,
          jsonb_strip_nulls(jsonb_build_object('old', o, 'new', n)));
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

-- ---------- 4. site settings ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  key        text PRIMARY KEY CHECK (key ~ '^[a-z0-9_.]{1,100}$'),
  value      jsonb NOT NULL DEFAULT 'null'::jsonb,
  is_public  boolean NOT NULL DEFAULT true,   -- false = only developers can read it
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads public settings" ON public.site_settings FOR SELECT TO anon, authenticated USING (is_public);
CREATE POLICY "Developers read all settings" ON public.site_settings FOR SELECT TO authenticated USING (public.is_developer());
CREATE POLICY "Developers insert settings" ON public.site_settings FOR INSERT TO authenticated WITH CHECK (public.is_developer());
CREATE POLICY "Developers update settings" ON public.site_settings FOR UPDATE TO authenticated USING (public.is_developer()) WITH CHECK (public.is_developer());
CREATE POLICY "Developers delete settings" ON public.site_settings FOR DELETE TO authenticated USING (public.is_developer());

CREATE OR REPLACE FUNCTION public.validate_site_setting()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF length(NEW.value::text) > 20000 THEN RAISE EXCEPTION 'Setting value too large'; END IF;
  IF NEW.key IN ('brand.primary_color','brand.secondary_color','brand.accent_color')
     AND jsonb_typeof(NEW.value) <> 'null'
     AND (jsonb_typeof(NEW.value) <> 'string' OR (NEW.value #>> '{}') !~ '^[0-9]{1,3} [0-9]{1,3}% [0-9]{1,3}%$') THEN
    RAISE EXCEPTION 'Colour must be an HSL triplet like "230 35%% 22%%"';
  END IF;
  IF NEW.key IN ('maintenance.enabled','chatbot.enabled','email.enabled') AND jsonb_typeof(NEW.value) <> 'boolean' THEN
    RAISE EXCEPTION '% must be true or false', NEW.key;
  END IF;
  IF NEW.key = 'theme.mode' AND (NEW.value #>> '{}') NOT IN ('light','dark') THEN
    RAISE EXCEPTION 'theme.mode must be light or dark';
  END IF;
  IF NEW.key = 'security.idle_timeout_minutes'
     AND (jsonb_typeof(NEW.value) <> 'number' OR (NEW.value #>> '{}')::numeric NOT BETWEEN 0 AND 1440) THEN
    RAISE EXCEPTION 'Idle timeout must be 0-1440 minutes';
  END IF;
  IF NEW.key IN ('site.logo_url','site.favicon_url') AND jsonb_typeof(NEW.value) = 'string'
     AND (NEW.value #>> '{}') <> '' AND (NEW.value #>> '{}') !~ '^(https://|/|data:image/)' THEN
    RAISE EXCEPTION 'Image URL must start with https://, / or data:image/';
  END IF;
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_site_setting_trg ON public.site_settings;
CREATE TRIGGER validate_site_setting_trg BEFORE INSERT OR UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.validate_site_setting();
DROP TRIGGER IF EXISTS audit_site_settings ON public.site_settings;
CREATE TRIGGER audit_site_settings AFTER INSERT OR UPDATE OR DELETE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.write_audit('key');

-- Defaults mirror what is hard-coded in the site today, so nothing changes visually.
INSERT INTO public.site_settings (key, value, is_public) VALUES
  ('site.name',            '"Axara Music Academy"', true),
  ('site.title',           '"Axara Music Academy - Learn Music from Expert Teachers"', true),
  ('site.description',     '"Axara Music Academy offers certified courses in Tabla, Harmonium, Classical Vocal, Guitar, and Sugam Sangeet. Start your musical journey today."', true),
  ('site.logo_url',        'null', true),
  ('site.favicon_url',     'null', true),
  ('site.footer_text',     '"Preserving the rich heritage of Indian classical music through dedicated teaching and learning. Join us on a musical journey."', true),
  ('site.copyright_text',  'null', true),
  ('brand.primary_color',  'null', true),
  ('brand.secondary_color','null', true),
  ('brand.accent_color',   'null', true),
  ('theme.mode',           '"light"', true),
  ('nav.hidden_pages',     '[]', true),
  ('contact.info',         '{"address":"Mangaon, Chavan Hospital","phone":"+91 98765 43210","email":"info@axaramusicacademy.com"}', true),
  ('content.faqs',         '[]', true),
  ('maintenance.enabled',  'false', true),
  ('maintenance.message',  '"We are performing scheduled maintenance. Please check back soon."', true),
  ('chatbot.enabled',      'true', true),
  ('chatbot.extra_instructions', '""', false),
  ('chatbot.model',        '""', false),
  ('email.enabled',        'true', false),
  ('email.from_address',   '""', false),
  ('security.idle_timeout_minutes', '0', true)
ON CONFLICT (key) DO NOTHING;

-- ---------- 5. account status (suspend / deactivate) ------------------------
CREATE TABLE IF NOT EXISTS public.user_account_status (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deactivated')),
  reason     text CHECK (char_length(reason) <= 500),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_account_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own status" ON public.user_account_status FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Developers read all status" ON public.user_account_status FOR SELECT TO authenticated USING (public.is_developer());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_account_status FROM anon, authenticated;  -- only via dev_set_account_status()
DROP TRIGGER IF EXISTS audit_account_status ON public.user_account_status;
CREATE TRIGGER audit_account_status AFTER INSERT OR UPDATE OR DELETE ON public.user_account_status
  FOR EACH ROW EXECUTE FUNCTION public.write_audit('user_id');

CREATE OR REPLACE FUNCTION public.dev_set_account_status(p_user uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_developer() THEN RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501'; END IF;
  IF p_status NOT IN ('active','suspended','deactivated') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'You cannot change your own account status'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user) THEN RAISE EXCEPTION 'User not found'; END IF;

  INSERT INTO public.user_account_status (user_id, status, reason, updated_by, updated_at)
  VALUES (p_user, p_status, left(p_reason, 500), auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, reason = EXCLUDED.reason,
                                      updated_by = EXCLUDED.updated_by, updated_at = now();

  -- Real enforcement: Supabase Auth refuses sign-in / token refresh for banned users.
  IF p_status = 'active' THEN
    UPDATE auth.users SET banned_until = NULL WHERE id = p_user;
  ELSE
    UPDATE auth.users SET banned_until = now() + interval '100 years' WHERE id = p_user;
    DELETE FROM auth.sessions WHERE user_id = p_user;   -- kills refresh tokens immediately
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.dev_set_account_status(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_set_account_status(uuid, text, text) TO authenticated;

-- ---------- 6. login history -------------------------------------------------
CREATE TABLE IF NOT EXISTS public.login_history (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_history_user_idx ON public.login_history (user_id, created_at DESC);
ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Developers read login history" ON public.login_history FOR SELECT TO authenticated USING (public.is_developer());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.login_history FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_login(p_user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.login_history WHERE user_id = auth.uid() AND created_at > now() - interval '1 minute') THEN RETURN; END IF;
  INSERT INTO public.login_history (user_id, user_agent) VALUES (auth.uid(), left(p_user_agent, 300));
END $$;
REVOKE ALL ON FUNCTION public.record_login(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_login(text) TO authenticated;

-- ---------- 7. system events (written by edge functions via service role) ----
CREATE TABLE IF NOT EXISTS public.system_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source     text NOT NULL,
  level      text NOT NULL DEFAULT 'error' CHECK (level IN ('info','warn','error')),
  message    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS system_events_created_idx ON public.system_events (created_at DESC);
ALTER TABLE public.system_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Developers read system events" ON public.system_events FOR SELECT TO authenticated USING (public.is_developer());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.system_events FROM anon, authenticated;

-- ---------- 8. courses: category + enrollment control (enforced in RLS) ------
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS enrollment_open boolean NOT NULL DEFAULT true;

DROP POLICY IF EXISTS "Users can create enrollments" ON public.enrollments;
CREATE POLICY "Users can create enrollments" ON public.enrollments FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.enrollment_open)
  );

DROP TRIGGER IF EXISTS audit_courses ON public.courses;
CREATE TRIGGER audit_courses AFTER INSERT OR UPDATE OR DELETE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.write_audit('id');

-- ---------- 9. developer RPCs: users, stats, storage limits -------------------
CREATE OR REPLACE FUNCTION public.dev_list_users(p_search text DEFAULT NULL, p_limit int DEFAULT 200)
RETURNS TABLE (user_id uuid, email text, full_name text, mobile_number text, student_id text,
               created_at timestamptz, last_sign_in_at timestamptz, roles text[], status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_developer() THEN RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, p.full_name, p.mobile_number, p.student_id, u.created_at, u.last_sign_in_at,
         COALESCE((SELECT array_agg(r.role::text ORDER BY r.role::text) FROM public.user_roles r WHERE r.user_id = u.id), '{}'),
         COALESCE(s.status, 'active')
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  LEFT JOIN public.user_account_status s ON s.user_id = u.id
  WHERE p_search IS NULL OR p_search = ''
        OR u.email ILIKE '%' || p_search || '%' OR p.full_name ILIKE '%' || p_search || '%' OR p.student_id ILIKE '%' || p_search || '%'
  ORDER BY u.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 1000);
END $$;
REVOKE ALL ON FUNCTION public.dev_list_users(text, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_list_users(text, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.dev_dashboard_stats()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.is_developer() THEN RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501'; END IF;
  SELECT jsonb_build_object(
    'students',            (SELECT count(*) FROM public.user_roles WHERE role = 'student'),
    'admins',              (SELECT count(*) FROM public.user_roles WHERE role = 'admin'),
    'developers',          (SELECT count(*) FROM public.user_roles WHERE role = 'developer'),
    'suspended',           (SELECT count(*) FROM public.user_account_status WHERE status <> 'active'),
    'active_courses',      (SELECT count(*) FROM public.courses WHERE is_active),
    'total_courses',       (SELECT count(*) FROM public.courses),
    'enrollments',         (SELECT count(*) FROM public.enrollments),
    'pending_enrollments', (SELECT count(*) FROM public.enrollments WHERE status = 'pending'),
    'pending_exams',       (SELECT count(*) FROM public.exam_registrations WHERE status = 'pending'),
    'unread_inquiries',    (SELECT count(*) FROM public.inquiries WHERE NOT is_read),
    'pending_reviews',     (SELECT count(*) FROM public.reviews WHERE status = 'pending'),
    'db_size_bytes',       pg_database_size(current_database()),
    'storage', COALESCE((SELECT jsonb_agg(jsonb_build_object('bucket', bucket_id, 'files', n, 'bytes', bytes))
                         FROM (SELECT bucket_id, count(*) n, COALESCE(sum((metadata ->> 'size')::bigint),0) bytes
                               FROM storage.objects GROUP BY bucket_id) t), '[]'::jsonb),
    'recent_registrations', COALESCE((SELECT jsonb_agg(x) FROM (
         SELECT full_name, email, created_at FROM public.profiles ORDER BY created_at DESC LIMIT 8) x), '[]'::jsonb),
    'recent_events', COALESCE((SELECT jsonb_agg(x) FROM (
         SELECT source, level, message, created_at FROM public.system_events ORDER BY created_at DESC LIMIT 10) x), '[]'::jsonb),
    'errors_24h', (SELECT count(*) FROM public.system_events WHERE level = 'error' AND created_at > now() - interval '24 hours')
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.dev_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_dashboard_stats() TO authenticated;

CREATE OR REPLACE FUNCTION public.dev_get_bucket_limits()
RETURNS TABLE (bucket text, is_public boolean, max_bytes bigint, allowed_mime_types text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_developer() THEN RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT b.id::text, b.public, b.file_size_limit, b.allowed_mime_types
               FROM storage.buckets b WHERE b.id IN ('exam-documents','results','gallery') ORDER BY b.id;
END $$;
REVOKE ALL ON FUNCTION public.dev_get_bucket_limits() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_get_bucket_limits() TO authenticated;

-- Changes the limits on the real storage bucket, so Storage itself rejects
-- oversize / wrong-type uploads regardless of what any client does.
CREATE OR REPLACE FUNCTION public.dev_set_bucket_limits(p_bucket text, p_max_bytes bigint, p_mimes text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_developer() THEN RAISE EXCEPTION 'Developer access required' USING ERRCODE = '42501'; END IF;
  IF p_bucket NOT IN ('exam-documents','results','gallery') THEN RAISE EXCEPTION 'Unknown bucket'; END IF;
  IF p_max_bytes IS NULL OR p_max_bytes < 10240 OR p_max_bytes > 52428800 THEN
    RAISE EXCEPTION 'Max size must be between 10 KB and 50 MB';
  END IF;
  IF p_mimes IS NULL OR cardinality(p_mimes) = 0 OR EXISTS (SELECT 1 FROM unnest(p_mimes) m WHERE m !~ '^[a-z0-9.+-]+/[a-z0-9.+*-]+$') THEN
    RAISE EXCEPTION 'Invalid MIME type list';
  END IF;
  UPDATE storage.buckets SET file_size_limit = p_max_bytes, allowed_mime_types = p_mimes WHERE id = p_bucket;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (auth.uid(), 'update', 'storage.buckets', p_bucket, jsonb_build_object('max_bytes', p_max_bytes, 'mime_types', p_mimes));
END $$;
REVOKE ALL ON FUNCTION public.dev_set_bucket_limits(text, bigint, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dev_set_bucket_limits(text, bigint, text[]) TO authenticated;

-- Audit direct role changes too (role grants/revokes by anyone)
DROP TRIGGER IF EXISTS audit_user_roles ON public.user_roles;
CREATE TRIGGER audit_user_roles AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.write_audit('user_id');

-- Realtime: lets open browser tabs pick up settings changes immediately.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

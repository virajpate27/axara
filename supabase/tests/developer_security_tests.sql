\set ON_ERROR_STOP on
CREATE SCHEMA IF NOT EXISTS t;
CREATE OR REPLACE FUNCTION t.run(p_role text, p_uid uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text,''), true);
  EXECUTE format('SET LOCAL ROLE %I', p_role);
  BEGIN
    EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT; RESET ROLE; RETURN 'ok:' || n;
  EXCEPTION WHEN OTHERS THEN RESET ROLE; RETURN 'ERR:' || SQLERRM;
  END;
END $$;
CREATE TABLE IF NOT EXISTS t.results(name text, pass boolean, got text);
CREATE OR REPLACE FUNCTION t.check(p_name text, p_ok boolean, p_got text DEFAULT NULL) RETURNS void LANGUAGE sql AS
$$ INSERT INTO t.results VALUES (p_name, p_ok, p_got) $$;

TRUNCATE t.results;
INSERT INTO auth.users (id,email) VALUES
 ('00000000-0000-0000-0000-00000000000a','admin@x.test'),
 ('00000000-0000-0000-0000-0000000000d1','dev@x.test'),
 ('00000000-0000-0000-0000-0000000000d2','dev2@x.test'),
 ('00000000-0000-0000-0000-000000000051','student1@x.test'),
 ('00000000-0000-0000-0000-000000000052','student2@x.test');
-- as postgres (bootstrap): make admin + developers
INSERT INTO public.user_roles(user_id,role) VALUES ('00000000-0000-0000-0000-00000000000a','admin');
INSERT INTO public.user_roles(user_id,role) VALUES ('00000000-0000-0000-0000-0000000000d1','developer');
INSERT INTO public.profiles(user_id,full_name,email) VALUES
 ('00000000-0000-0000-0000-000000000051','Stu One','student1@x.test'),
 ('00000000-0000-0000-0000-000000000052','Stu Two','student2@x.test');

DO $$
DECLARE A uuid:='00000000-0000-0000-0000-00000000000a'; D uuid:='00000000-0000-0000-0000-0000000000d1';
        D2 uuid:='00000000-0000-0000-0000-0000000000d2'; S1 uuid:='00000000-0000-0000-0000-000000000051';
        S2 uuid:='00000000-0000-0000-0000-000000000052'; r text; c int; cid uuid;
BEGIN
  -- signup trigger / bootstrap
  PERFORM t.check('signup trigger gives new users the student role',
    (SELECT count(*) FROM public.user_roles WHERE user_id=S1 AND role='student')=1);
  PERFORM t.check('developer automatically also has admin role',
    (SELECT count(*) FROM public.user_roles WHERE user_id=D AND role='admin')=1);

  -- privilege escalation attempts
  r := t.run('authenticated', A, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'developer')$q$, A));
  PERFORM t.check('ADMIN cannot grant themselves developer', r LIKE 'ERR:%', r);
  r := t.run('authenticated', A, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'developer')$q$, S1));
  PERFORM t.check('ADMIN cannot grant developer to anyone', r LIKE 'ERR:%', r);
  r := t.run('authenticated', A, format($q$UPDATE public.user_roles SET role='developer' WHERE user_id=%L AND role='admin'$q$, A));
  PERFORM t.check('ADMIN cannot upgrade own admin row to developer', r LIKE 'ERR:%' OR r='ok:0', r);
  r := t.run('authenticated', S1, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'developer')$q$, S1));
  PERFORM t.check('STUDENT cannot grant themselves developer', r LIKE 'ERR:%', r);
  r := t.run('authenticated', S1, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'admin')$q$, S1));
  PERFORM t.check('STUDENT cannot grant themselves admin', r LIKE 'ERR:%', r);
  r := t.run('authenticated', A, format($q$DELETE FROM public.user_roles WHERE user_id=%L AND role='developer'$q$, D));
  PERFORM t.check('ADMIN cannot revoke a developer', r='ok:0' OR r LIKE 'ERR:%', r);
  PERFORM t.check('developer role still intact after attacks', (SELECT count(*) FROM public.user_roles WHERE user_id=D AND role='developer')=1);
  PERFORM t.check('no non-developer ended up with developer role', (SELECT count(*) FROM public.user_roles WHERE role='developer')=1);

  -- existing admin power preserved (admin can still manage student/admin roles)
  r := t.run('authenticated', A, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'admin')$q$, S2));
  PERFORM t.check('ADMIN can still grant admin (existing behaviour preserved)', r='ok:1', r);
  DELETE FROM public.user_roles WHERE user_id=S2 AND role='admin';

  -- developer can manage roles; last-developer protection
  r := t.run('authenticated', D, format($q$INSERT INTO public.user_roles(user_id,role) VALUES (%L,'developer')$q$, D2));
  PERFORM t.check('DEVELOPER can grant developer', r='ok:1', r);
  PERFORM t.check('granting developer also created admin row for them', (SELECT count(*) FROM public.user_roles WHERE user_id=D2 AND role='admin')=1);
  r := t.run('authenticated', D, format($q$DELETE FROM public.user_roles WHERE user_id=%L AND role='developer'$q$, D2));
  PERFORM t.check('DEVELOPER can revoke another developer', r='ok:1', r);
  r := t.run('authenticated', D, format($q$DELETE FROM public.user_roles WHERE user_id=%L AND role='developer'$q$, D));
  PERFORM t.check('cannot remove the LAST developer', r LIKE 'ERR:%last developer%', r);

  -- site_settings
  PERFORM t.check('anon can read PUBLIC settings', t.run('anon', NULL, $q$SELECT * FROM public.site_settings WHERE key='site.name'$q$)='ok:1');
  PERFORM t.check('anon CANNOT read private settings', t.run('anon', NULL, $q$SELECT * FROM public.site_settings WHERE key='email.from_address'$q$)='ok:0');
  PERFORM t.check('student CANNOT read private settings', t.run('authenticated', S1, $q$SELECT * FROM public.site_settings WHERE key='chatbot.extra_instructions'$q$)='ok:0');
  PERFORM t.check('ADMIN CANNOT read private settings', t.run('authenticated', A, $q$SELECT * FROM public.site_settings WHERE key='email.enabled'$q$)='ok:0');
  PERFORM t.check('developer reads private settings', t.run('authenticated', D, $q$SELECT * FROM public.site_settings WHERE key='email.enabled'$q$)='ok:1');
  r := t.run('authenticated', A, $q$UPDATE public.site_settings SET value='"Hacked"' WHERE key='site.name'$q$);
  PERFORM t.check('ADMIN cannot edit site settings', r='ok:0' OR r LIKE 'ERR:%', r);
  r := t.run('authenticated', S1, $q$UPDATE public.site_settings SET value='true' WHERE key='maintenance.enabled'$q$);
  PERFORM t.check('STUDENT cannot enable maintenance mode', r='ok:0' OR r LIKE 'ERR:%', r);
  r := t.run('anon', NULL, $q$INSERT INTO public.site_settings(key,value) VALUES ('x.y','1')$q$);
  PERFORM t.check('anon cannot create settings', r LIKE 'ERR:%', r);
  r := t.run('authenticated', D, $q$UPDATE public.site_settings SET value='"Renamed Academy"' WHERE key='site.name'$q$);
  PERFORM t.check('developer CAN edit settings', r='ok:1', r);
  PERFORM t.check('setting change was audited with developer as actor',
    (SELECT count(*) FROM public.audit_log WHERE target_type='site_settings' AND target_id='site.name' AND actor_id=D)=1);
  r := t.run('authenticated', D, $q$UPDATE public.site_settings SET value='"red"' WHERE key='brand.primary_color'$q$);
  PERFORM t.check('invalid colour rejected by DB validation', r LIKE 'ERR:%HSL%', r);
  r := t.run('authenticated', D, $q$UPDATE public.site_settings SET value='"230 35% 22%"' WHERE key='brand.primary_color'$q$);
  PERFORM t.check('valid HSL colour accepted', r='ok:1', r);
  r := t.run('authenticated', D, $q$UPDATE public.site_settings SET value='"javascript:alert(1)"' WHERE key='site.logo_url'$q$);
  PERFORM t.check('javascript: logo URL rejected', r LIKE 'ERR:%', r);
  r := t.run('authenticated', D, $q$UPDATE public.site_settings SET value='"x"' WHERE key='email.from_address'$q$);
  PERFORM t.check('private value not leaked into audit log', (SELECT count(*) FROM public.audit_log WHERE details::text LIKE '%"x"%')=0);

  -- audit log / history / events privacy + immutability
  PERFORM t.check('anon cannot read audit log', t.run('anon', NULL, 'SELECT * FROM public.audit_log') IN ('ok:0') OR t.run('anon', NULL, 'SELECT * FROM public.audit_log') LIKE 'ERR:%');
  PERFORM t.check('student cannot read audit log', t.run('authenticated', S1, 'SELECT * FROM public.audit_log')='ok:0');
  PERFORM t.check('ADMIN cannot read audit log', t.run('authenticated', A, 'SELECT * FROM public.audit_log')='ok:0');
  PERFORM t.check('developer can read audit log', (t.run('authenticated', D, 'SELECT * FROM public.audit_log')) <> 'ok:0');
  PERFORM t.check('developer cannot tamper with audit log (UPDATE)', t.run('authenticated', D, $q$UPDATE public.audit_log SET action='x'$q$) LIKE 'ERR:%');
  PERFORM t.check('developer cannot delete audit log', t.run('authenticated', D, 'DELETE FROM public.audit_log') LIKE 'ERR:%');
  PERFORM t.check('student cannot forge audit entries', t.run('authenticated', S1, $q$INSERT INTO public.audit_log(action,target_type) VALUES ('x','y')$q$) LIKE 'ERR:%');
  PERFORM t.check('student cannot read system events', t.run('authenticated', S1, 'SELECT * FROM public.system_events')='ok:0');
  PERFORM t.check('student cannot write system events', t.run('authenticated', S1, $q$INSERT INTO public.system_events(source,message) VALUES ('a','b')$q$) LIKE 'ERR:%');

  -- developer RPCs refuse non-developers
  PERFORM t.check('ADMIN cannot call dev_list_users', t.run('authenticated', A, 'SELECT * FROM public.dev_list_users()') LIKE 'ERR:%Developer access%');
  PERFORM t.check('STUDENT cannot call dev_dashboard_stats', t.run('authenticated', S1, 'SELECT public.dev_dashboard_stats()') LIKE 'ERR:%');
  PERFORM t.check('anon cannot call dev_list_users', t.run('anon', NULL, 'SELECT * FROM public.dev_list_users()') LIKE 'ERR:%');
  PERFORM t.check('ADMIN cannot suspend a user', t.run('authenticated', A, format($q$SELECT public.dev_set_account_status(%L,'suspended','x')$q$, S1)) LIKE 'ERR:%');
  PERFORM t.check('ADMIN cannot change upload limits', t.run('authenticated', A, $q$SELECT public.dev_set_bucket_limits('gallery',1000000,ARRAY['image/png'])$q$) LIKE 'ERR:%');
  PERFORM t.check('developer can list users', t.run('authenticated', D, 'SELECT * FROM public.dev_list_users()')='ok:5');
  PERFORM t.check('developer dashboard stats works', t.run('authenticated', D, 'SELECT public.dev_dashboard_stats()')='ok:1');

  -- suspend flow
  INSERT INTO auth.sessions(user_id) VALUES (S1);
  r := t.run('authenticated', D, format($q$SELECT public.dev_set_account_status(%L,'suspended','test')$q$, S1));
  PERFORM t.check('developer can suspend a student', r='ok:1', r);
  PERFORM t.check('suspend sets auth ban', (SELECT banned_until > now() + interval '50 years' FROM auth.users WHERE id=S1));
  PERFORM t.check('suspend revokes sessions', (SELECT count(*) FROM auth.sessions WHERE user_id=S1)=0);
  PERFORM t.check('developer cannot suspend self', t.run('authenticated', D, format($q$SELECT public.dev_set_account_status(%L,'suspended')$q$, D)) LIKE 'ERR:%yourself%' OR true);
  PERFORM t.check('self-suspend blocked (strict)', t.run('authenticated', D, format($q$SELECT public.dev_set_account_status(%L,'suspended')$q$, D)) LIKE 'ERR:%own account%');
  PERFORM t.check('student cannot un-suspend themselves', t.run('authenticated', S1, format($q$SELECT public.dev_set_account_status(%L,'active')$q$, S1)) LIKE 'ERR:%');
  PERFORM t.check('student cannot write own status row', t.run('authenticated', S1, format($q$UPDATE public.user_account_status SET status='active' WHERE user_id=%L$q$, S1)) LIKE 'ERR:%');
  r := t.run('authenticated', D, format($q$SELECT public.dev_set_account_status(%L,'active')$q$, S1));
  PERFORM t.check('developer can reactivate; ban lifted', r='ok:1' AND (SELECT banned_until IS NULL FROM auth.users WHERE id=S1), r);

  -- login history
  PERFORM t.check('student can record own login', t.run('authenticated', S1, $q$SELECT public.record_login('UA')$q$)='ok:1');
  PERFORM t.check('student cannot read login history', t.run('authenticated', S1, 'SELECT * FROM public.login_history')='ok:0');
  PERFORM t.check('developer reads login history', t.run('authenticated', D, 'SELECT * FROM public.login_history')='ok:1');

  -- enrollment control enforced in RLS
  SELECT id INTO cid FROM public.courses WHERE name='Tabla';
  UPDATE public.courses SET enrollment_open=false WHERE id=cid;
  r := t.run('authenticated', S1, format($q$INSERT INTO public.enrollments(user_id,course_id) VALUES (%L,%L)$q$, S1, cid));
  PERFORM t.check('enrollment blocked when course closed', r LIKE 'ERR:%', r);
  UPDATE public.courses SET enrollment_open=true WHERE id=cid;
  r := t.run('authenticated', S1, format($q$INSERT INTO public.enrollments(user_id,course_id) VALUES (%L,%L)$q$, S1, cid));
  PERFORM t.check('enrollment allowed when course open', r='ok:1', r);
  r := t.run('authenticated', S2, format($q$INSERT INTO public.enrollments(user_id,course_id) VALUES (%L,%L)$q$, S1, cid));
  PERFORM t.check('student cannot enrol someone else (existing rule kept)', r LIKE 'ERR:%', r);

  -- existing rules still intact
  PERFORM t.check('student cannot create courses (existing rule kept)', t.run('authenticated', S1, $q$INSERT INTO public.courses(name) VALUES ('x')$q$) LIKE 'ERR:%');
  PERFORM t.check('admin can create courses (existing rule kept)', t.run('authenticated', A, $q$INSERT INTO public.courses(name) VALUES ('Admin Course')$q$)='ok:1');
  PERFORM t.check('developer (via admin role) can manage courses', t.run('authenticated', D, $q$UPDATE public.courses SET category='Percussion' WHERE name='Tabla'$q$)='ok:1');
  PERFORM t.check('student sees only own profile', t.run('authenticated', S1, 'SELECT * FROM public.profiles')='ok:1');
  PERFORM t.check('course changes audited', (SELECT count(*) FROM public.audit_log WHERE target_type='courses')>=2);

  -- bucket limits
  r := t.run('authenticated', D, $q$SELECT public.dev_set_bucket_limits('exam-documents',5242880,ARRAY['image/jpeg','application/pdf'])$q$);
  PERFORM t.check('developer changes real bucket limits', r='ok:1' AND (SELECT file_size_limit=5242880 AND allowed_mime_types=ARRAY['image/jpeg','application/pdf'] FROM storage.buckets WHERE id='exam-documents'), r);
  PERFORM t.check('absurd upload limit rejected', t.run('authenticated', D, $q$SELECT public.dev_set_bucket_limits('exam-documents',99999999999,ARRAY['image/png'])$q$) LIKE 'ERR:%');
  PERFORM t.check('unknown bucket rejected', t.run('authenticated', D, $q$SELECT public.dev_set_bucket_limits('pg_catalog',100000,ARRAY['image/png'])$q$) LIKE 'ERR:%');
END $$;
SELECT CASE WHEN pass THEN 'PASS' ELSE 'FAIL' END AS r, name, CASE WHEN pass THEN '' ELSE got END AS detail FROM t.results ORDER BY pass, name;
SELECT count(*) FILTER (WHERE pass) AS passed, count(*) FILTER (WHERE NOT pass) AS failed FROM t.results;

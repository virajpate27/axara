
-- Add selected_level column to enrollments
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS selected_level integer NOT NULL DEFAULT 1;

-- Add unique constraint for user + course + level  
ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_user_course_level_unique UNIQUE (user_id, course_id, selected_level);


-- Add teacher and class_timing to courses
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS teacher text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS class_timing text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS course_history text;

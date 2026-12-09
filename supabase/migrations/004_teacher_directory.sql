-- Central teacher directory and department-head assignment.
-- Safe to run more than once.
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
  designation TEXT NOT NULL DEFAULT '',
  academic_qualification TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  photo_url TEXT,
  bio TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.attendance_settings
  ADD COLUMN IF NOT EXISTS head_teacher_id UUID
  REFERENCES public.teachers(id) ON DELETE SET NULL;

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active teachers" ON public.teachers;
CREATE POLICY "Public can view active teachers"
  ON public.teachers FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage teachers" ON public.teachers;
CREATE POLICY "Admins manage teachers"
  ON public.teachers FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT ON public.teachers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT SELECT, UPDATE ON public.attendance_settings TO authenticated;

CREATE INDEX IF NOT EXISTS teachers_active_order_idx
  ON public.teachers (is_active, display_order, full_name);

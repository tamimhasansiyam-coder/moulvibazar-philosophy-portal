DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.attendance_sessions') IS NULL
     OR to_regclass('public.attendance_records') IS NULL
     OR to_regclass('public.academic_sessions') IS NULL
     OR to_regclass('public.course_offerings') IS NULL THEN
    RAISE EXCEPTION 'Required portal tables are missing after migrations.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'role'
  ) THEN
    RAISE EXCEPTION 'profiles.role is missing.';
  END IF;

  IF NOT (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'public.profiles'::regclass
  ) THEN
    RAISE EXCEPTION 'RLS is not enabled on public.profiles.';
  END IF;

  IF NOT (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'public.attendance_records'::regclass
  ) THEN
    RAISE EXCEPTION 'RLS is not enabled on public.attendance_records.';
  END IF;
END
$$;

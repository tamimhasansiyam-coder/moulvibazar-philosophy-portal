-- Static security contract for teacher attendance submission.
-- Runs against the disposable Supabase database after the full migration chain.

DO $test$
DECLARE
  roster_source TEXT;
  save_source TEXT;
  policy_check TEXT;
  audit_rls BOOLEAN;
BEGIN
  SELECT prosrc INTO roster_source
  FROM pg_proc
  WHERE oid = 'public.get_attendance_student_roster(integer,integer)'::regprocedure;

  IF roster_source IS NULL OR position('teacher' IN roster_source) = 0 THEN
    RAISE EXCEPTION 'Attendance roster RPC does not authorize teachers.';
  END IF;

  IF position('actor_role IS NULL' IN roster_source) = 0 THEN
    RAISE EXCEPTION 'Attendance roster RPC must fail closed for identities without an active profile.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.guard_attendance_session_write()'::regprocedure
      AND prosecdef = TRUE
      AND position('actor_role IS NULL' IN prosrc) > 0
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.guard_attendance_record_write()'::regprocedure
      AND prosecdef = TRUE
      AND position('actor_role IS NULL' IN prosrc) > 0
  ) THEN
    RAISE EXCEPTION 'Attendance write guards must be SECURITY DEFINER and fail closed across profile RLS.';
  END IF;

  SELECT prosrc INTO save_source
  FROM pg_proc
  WHERE oid = 'public.save_attendance_session(uuid,date,uuid,text,text,text,jsonb,uuid)'::regprocedure;

  IF save_source IS NULL
     OR position('actor_role = ''teacher'' AND p_session_id IS NOT NULL' IN save_source) = 0 THEN
    RAISE EXCEPTION 'Attendance save RPC must allow teacher creation but reject teacher historical edits.';
  END IF;

  SELECT with_check INTO policy_check
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'attendance_sessions'
    AND policyname = 'Staff can insert verified attendance sessions';

  IF policy_check IS NULL OR position('teacher' IN policy_check) = 0 THEN
    RAISE EXCEPTION 'Teacher session INSERT policy is missing.';
  END IF;

  SELECT with_check INTO policy_check
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'attendance_records'
    AND policyname = 'Staff can insert verified attendance records';

  IF policy_check IS NULL OR position('teacher' IN policy_check) = 0 THEN
    RAISE EXCEPTION 'Teacher attendance-record INSERT policy is missing.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendance_sessions'
      AND policyname = 'Admins can update attendance sessions'
      AND position('is_admin' IN COALESCE(qual, '')) > 0
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendance_sessions'
      AND policyname = 'Admins can delete attendance sessions'
      AND position('is_admin' IN COALESCE(qual, '')) > 0
  ) THEN
    RAISE EXCEPTION 'Historical attendance session updates/deletes must remain administrator-only.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendance_records'
      AND policyname = 'Admins can update attendance records'
      AND position('is_admin' IN COALESCE(qual, '')) > 0
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attendance_records'
      AND policyname = 'Admins can delete attendance records'
      AND position('is_admin' IN COALESCE(qual, '')) > 0
  ) THEN
    RAISE EXCEPTION 'Historical attendance record updates/deletes must remain administrator-only.';
  END IF;

  SELECT relrowsecurity INTO audit_rls
  FROM pg_class
  WHERE oid = 'public.attendance_audit_events'::regclass;

  IF audit_rls IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Attendance audit table must have RLS enabled.';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.attendance_audit_events', 'SELECT')
     OR has_table_privilege('authenticated', 'public.attendance_audit_events', 'INSERT')
     OR has_table_privilege('authenticated', 'public.attendance_audit_events', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.attendance_audit_events', 'DELETE') THEN
    RAISE EXCEPTION 'Authenticated users must have read-only SQL privileges on the audit table.';
  END IF;

  IF (SELECT count(*) FROM pg_trigger
      WHERE tgrelid IN ('public.attendance_sessions'::regclass, 'public.attendance_records'::regclass)
        AND NOT tgisinternal
        AND tgname IN ('attendance_sessions_audit', 'attendance_records_audit')) <> 2 THEN
    RAISE EXCEPTION 'Both attendance audit triggers must be installed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.get_attendance_report(text,text,uuid,text,integer,integer)'::regprocedure
      AND position('department_admin' IN prosrc) > 0
      AND position('super_admin' IN prosrc) > 0
  ) THEN
    RAISE EXCEPTION 'Attendance reporting authorization contract is missing.';
  END IF;
END;
$test$;

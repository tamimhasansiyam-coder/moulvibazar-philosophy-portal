-- Restore the attendance student roster RPC required by AttendanceManager.
-- Narrowly scoped: does not apply the remaining policy/trigger/write-RPC changes from migration 031.
BEGIN;
CREATE OR REPLACE FUNCTION public.get_attendance_student_roster(
  p_limit INTEGER DEFAULT 500,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  roll_number TEXT,
  reg_number TEXT,
  session TEXT,
  semester TEXT,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500);
  safe_offset INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() IS NULL
     OR public.current_user_role() NOT IN ('department_admin', 'super_admin') THEN
    RAISE EXCEPTION 'You are not authorized to view the attendance student roster.';
  END IF;

  RETURN QUERY
  SELECT
    student.id,
    student.full_name,
    student.roll_number,
    student.reg_number,
    student.session,
    student.semester,
    COUNT(*) OVER ()::BIGINT
  FROM public.profiles AS student
  WHERE student.role = 'student'
    AND student.status = 'active'
  ORDER BY
    student.session NULLS LAST,
    student.semester NULLS LAST,
    student.roll_number NULLS LAST,
    student.id
  LIMIT safe_limit
  OFFSET safe_offset;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER)
  TO authenticated;
REVOKE ALL ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_attendance_student_roster(INTEGER, INTEGER) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

-- Restrict administrative write policies to authenticated sessions.
-- Public SELECT policies for published/department information are intentionally retained.
-- Apply after role hierarchy migration 007 so is_admin() has the final role semantics.

DO $migration$
DECLARE
  item RECORD;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('attendance_records', 'Only admins can insert or update attendance records'),
      ('attendance_sessions', 'Admins can manage attendance sessions'),
      ('attendance_settings', 'Admins can update attendance settings'),
      ('class_routines', 'Admins can manage class routines'),
      ('courses', 'Admins can manage courses'),
      ('notices', 'Only admins can create, update, or delete notices'),
      ('study_materials', 'Admins can manage study materials')
    ) AS policies(table_name, policy_name)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', item.policy_name, item.table_name);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())',
      item.policy_name,
      item.table_name
    );
  END LOOP;
END
$migration$;

-- Attendance is private to signed-in students and authorized administrators.
DROP POLICY IF EXISTS "Students can view their own attendance records"
  ON public.attendance_records;
CREATE POLICY "Students can view their own attendance records"
  ON public.attendance_records
  FOR SELECT TO authenticated
  USING (auth.uid() = student_id OR public.is_admin());

-- Audit logs are never public; only signed-in administrators may create or view them.
DROP POLICY IF EXISTS "Admins can create audit logs" ON public.audit_logs;
CREATE POLICY "Admins can create audit logs"
  ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    AND actor_id = auth.uid()
  );

DROP POLICY IF EXISTS "Only admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Only admins can view audit logs"
  ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

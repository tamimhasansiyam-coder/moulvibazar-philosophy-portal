-- Tighten exposed function execution, pin a mutable search_path, and
-- remove avoidable overlapping permissive policies / per-row auth evaluation.

BEGIN;

-- Trigger functions are invoked by their triggers, not through PostgREST RPC.
-- They do not need EXECUTE for API roles.
REVOKE ALL ON FUNCTION public.guard_academic_catalog_parent_delete()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_course_offering_identity_update()
  FROM PUBLIC, anon, authenticated;
-- Profile privilege protection is enforced by the existing trigger;
-- no protect_profile_privileges() function exists in migrations 001–029.
REVOKE ALL ON FUNCTION public.sync_auth_user_email_to_profile()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_academic_course_offering()
  FROM PUBLIC, anon, authenticated;

-- These helpers are required by authenticated RLS policies, but not by anon.
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_active_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;

-- Keep the trigger's object resolution deterministic.
ALTER FUNCTION public.guard_chat_message_update()
  SET search_path = pg_catalog, public;

-- Remove obsolete broad policies left by the original baseline. These policies
-- predate the privacy/session restrictions and their PUBLIC role scope can
-- continue granting access even after narrower authenticated policies exist.
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can post chat messages" ON public.class_chat_messages;
DROP POLICY IF EXISTS "Users can delete their own messages, admins can moderate any"
  ON public.class_chat_messages;

-- Optimize the remaining baseline profile identity checks. Keep the original
-- role/status equality checks, but evaluate auth.uid() once per statement.
ALTER POLICY "Users can update own permitted profile fields"
  ON public.profiles
  USING ((SELECT auth.uid()) = id)
  WITH CHECK (
    (SELECT auth.uid()) = id
    AND role = (
      SELECT p.role FROM public.profiles AS p
      WHERE p.id = (SELECT auth.uid())
    )
    AND status = (
      SELECT p.status FROM public.profiles AS p
      WHERE p.id = (SELECT auth.uid())
    )
  );

ALTER POLICY "Service role / Registration profile insert"
  ON public.profiles
  WITH CHECK ((SELECT auth.uid()) = id);

-- RLS init-plan optimizations for identity and role helper calls.
ALTER POLICY "Students can view their own attendance records"
  ON public.attendance_records
  USING ((SELECT auth.uid()) = student_id OR (SELECT public.is_admin()));

ALTER POLICY "Admins can create audit logs"
  ON public.audit_logs
  WITH CHECK ((SELECT public.is_admin()) AND actor_id = (SELECT auth.uid()));

ALTER POLICY "Authenticated users post only into permitted sessions"
  ON public.class_chat_messages
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND session_id IS NOT NULL
    AND (SELECT public.current_user_role()) = ANY (
      ARRAY['student'::text, 'teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
    AND EXISTS (
      SELECT 1
      FROM public.teacher_chat_sessions AS s
      WHERE s.id = class_chat_messages.session_id
        AND (
          s.is_active = true
          OR (
            s.teacher_id = (SELECT auth.uid())
            AND (SELECT public.is_active_teacher_or_admin())
          )
          OR (SELECT public.is_active_admin())
        )
    )
  );

ALTER POLICY "Authors and department admins delete chat messages"
  ON public.class_chat_messages
  USING (author_id = (SELECT auth.uid()) OR (SELECT public.is_active_admin()));

ALTER POLICY "Authors edit own chat messages"
  ON public.class_chat_messages
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));

ALTER POLICY "Public and staff can view course offerings"
  ON public.course_offerings
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.academic_sessions AS s
        WHERE s.id = course_offerings.academic_session_id AND s.is_active = true
      )
      AND EXISTS (
        SELECT 1 FROM public.courses AS c
        WHERE c.id = course_offerings.course_id AND c.is_active = true
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.status = 'active'
        AND p.role = ANY (ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text])
    )
  );

ALTER POLICY "Authenticated users can create comments"
  ON public.notice_comments
  WITH CHECK (
    (SELECT auth.uid()) = author_id
    AND EXISTS (
      SELECT 1 FROM public.notices AS n
      WHERE n.id = notice_comments.notice_id
        AND n.publication_status = 'published'
    )
  );

ALTER POLICY "Users can delete own comments; admins can delete any"
  ON public.notice_comments
  USING ((SELECT auth.uid()) = author_id OR (SELECT public.is_admin()));

ALTER POLICY "Users can update or delete own comments; admins can moderate all"
  ON public.notice_comments
  USING ((SELECT auth.uid()) = author_id OR (SELECT public.is_admin()))
  WITH CHECK (
    ((SELECT auth.uid()) = author_id OR (SELECT public.is_admin()))
    AND (
      (SELECT public.is_admin())
      OR EXISTS (
        SELECT 1 FROM public.notices AS n
        WHERE n.id = notice_comments.notice_id
          AND n.publication_status = 'published'
      )
    )
  );

ALTER POLICY "Students and teaching staff read permitted inquiries"
  ON public.student_inquiries
  USING (
    student_id = (SELECT auth.uid())
    OR (SELECT public.is_active_teacher_or_admin())
  );

ALTER POLICY "Students create their own inquiries"
  ON public.student_inquiries
  WITH CHECK (
    student_id = (SELECT auth.uid())
    AND (SELECT public.current_user_role()) = 'student'
  );

ALTER POLICY "Applicants and admins can view teacher applications"
  ON public.teacher_applications
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

ALTER POLICY "Hide private Developer teacher application"
  ON public.teacher_applications
  USING (NOT is_private OR user_id = (SELECT auth.uid()));

ALTER POLICY "Teachers create their own directives"
  ON public.teacher_directives
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND (SELECT public.is_active_teacher_or_admin())
  );

ALTER POLICY "Authors and department admins delete directives"
  ON public.teacher_directives
  USING (
    teacher_id = (SELECT auth.uid())
    OR (SELECT public.is_active_admin())
  );

ALTER POLICY "Hide private Developer teacher directory row"
  ON public.teachers
  USING (NOT is_private OR profile_id = (SELECT auth.uid()));

ALTER POLICY "Protect private Developer teacher directory delete"
  ON public.teachers
  USING (NOT is_private OR profile_id = (SELECT auth.uid()));

ALTER POLICY "Protect private Developer teacher directory insert"
  ON public.teachers
  WITH CHECK (NOT is_private OR profile_id = (SELECT auth.uid()));

ALTER POLICY "Protect private Developer teacher directory update"
  ON public.teachers
  USING (NOT is_private OR profile_id = (SELECT auth.uid()))
  WITH CHECK (NOT is_private OR profile_id = (SELECT auth.uid()));

-- Complete role-helper init-plan optimization for department chat/directives reads.
ALTER POLICY "Active department users read chat messages"
  ON public.class_chat_messages
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['student'::text, 'teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

ALTER POLICY "Active department users read directives"
  ON public.teacher_directives
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['student'::text, 'teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

-- Academic sessions: separate anon and authenticated policies to avoid overlap.
DROP POLICY IF EXISTS "Anyone can view active academic sessions" ON public.academic_sessions;
DROP POLICY IF EXISTS "Authenticated staff can view all academic sessions" ON public.academic_sessions;

CREATE POLICY "Anon can view active academic sessions"
  ON public.academic_sessions
  FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated users can view active or staff academic sessions"
  ON public.academic_sessions
  FOR SELECT TO authenticated
  USING (
    is_active = true
    OR (SELECT public.is_active_teacher_or_admin())
  );

-- Attendance records: admin write permissions are separated from SELECT.
DROP POLICY IF EXISTS "Only admins can insert or update attendance records"
  ON public.attendance_records;

CREATE POLICY "Admins can insert attendance records"
  ON public.attendance_records
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update attendance records"
  ON public.attendance_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete attendance records"
  ON public.attendance_records
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Attendance sessions: normalize both the clean-install and legacy Production
-- policy names before creating the canonical role-aware read policy. Production
-- has historically used "Active users can view attendance sessions", while the
-- checked-in migration 002 uses "Authenticated users can view attendance sessions".
-- ALTER POLICY against only one name would fail on the other schema variant.
DROP POLICY IF EXISTS "Admins can manage attendance sessions"
  ON public.attendance_sessions;
DROP POLICY IF EXISTS "Active users can view attendance sessions"
  ON public.attendance_sessions;
DROP POLICY IF EXISTS "Authenticated users can view attendance sessions"
  ON public.attendance_sessions;

CREATE POLICY "Authenticated users can view attendance sessions"
  ON public.attendance_sessions
  FOR SELECT
  TO authenticated
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['student'::text, 'teacher'::text, 'admin'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

CREATE POLICY "Admins can insert attendance sessions"
  ON public.attendance_sessions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update attendance sessions"
  ON public.attendance_sessions
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete attendance sessions"
  ON public.attendance_sessions
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Attendance settings are edited in-place; the old ALL policy was broader
-- than the UI and overlapped with public SELECT.
DROP POLICY IF EXISTS "Admins can update attendance settings"
  ON public.attendance_settings;

CREATE POLICY "Admins can update attendance settings"
  ON public.attendance_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- Class routines: public read and staff writes are independent.
DROP POLICY IF EXISTS "Admins can manage class routines" ON public.class_routines;
DROP POLICY IF EXISTS "Anyone can view published routines" ON public.class_routines;

CREATE POLICY "Anon can view published routines"
  ON public.class_routines
  FOR SELECT TO anon
  USING (is_published = true);

CREATE POLICY "Authenticated users can view published routines or all as admins"
  ON public.class_routines
  FOR SELECT TO authenticated
  USING (is_published = true OR (SELECT public.is_admin()));

CREATE POLICY "Admins can insert class routines"
  ON public.class_routines
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update class routines"
  ON public.class_routines
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete class routines"
  ON public.class_routines
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Courses: public SELECT remains; staff write actions are split.
DROP POLICY IF EXISTS "Active staff can manage courses" ON public.courses;

CREATE POLICY "Active staff can insert courses"
  ON public.courses
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

CREATE POLICY "Active staff can update courses"
  ON public.courses
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  )
  WITH CHECK (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

CREATE POLICY "Active staff can delete courses"
  ON public.courses
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

-- Notices: split public and authenticated reads; admin writes are separate.
DROP POLICY IF EXISTS "Only admins can create, update, or delete notices" ON public.notices;
DROP POLICY IF EXISTS "Public can view published notices" ON public.notices;

CREATE POLICY "Anon can view published notices"
  ON public.notices
  FOR SELECT TO anon
  USING (publication_status = 'published');

CREATE POLICY "Authenticated users can view published notices or all as admins"
  ON public.notices
  FOR SELECT TO authenticated
  USING (publication_status = 'published' OR (SELECT public.is_admin()));

CREATE POLICY "Admins can insert notices"
  ON public.notices
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update notices"
  ON public.notices
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete notices"
  ON public.notices
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Study materials: split public and authenticated reads; admin writes are separate.
DROP POLICY IF EXISTS "Admins can manage study materials" ON public.study_materials;
DROP POLICY IF EXISTS "Anyone can view published study materials" ON public.study_materials;

CREATE POLICY "Anon can view published study materials"
  ON public.study_materials
  FOR SELECT TO anon
  USING (is_published = true);

CREATE POLICY "Authenticated users can view published materials or all as admins"
  ON public.study_materials
  FOR SELECT TO authenticated
  USING (is_published = true OR (SELECT public.is_admin()));

CREATE POLICY "Admins can insert study materials"
  ON public.study_materials
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update study materials"
  ON public.study_materials
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete study materials"
  ON public.study_materials
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Teacher chat sessions: one permissive policy per action, with owner/admin
-- access combined in the same expression.
DROP POLICY IF EXISTS "Department admins manage all sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Teachers create their own sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Teachers delete their own sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Teachers update their own sessions" ON public.teacher_chat_sessions;

ALTER POLICY "Active department users read chat sessions"
  ON public.teacher_chat_sessions
  USING (
    (SELECT public.current_user_role()) = ANY (
      ARRAY['student'::text, 'teacher'::text, 'department_admin'::text, 'super_admin'::text]
    )
  );

CREATE POLICY "Permitted department users create chat sessions"
  ON public.teacher_chat_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_active_admin())
    OR (
      teacher_id = (SELECT auth.uid())
      AND (SELECT public.current_user_role()) = ANY (
        ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
      )
    )
  );

CREATE POLICY "Permitted department users update chat sessions"
  ON public.teacher_chat_sessions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_active_admin())
    OR (
      teacher_id = (SELECT auth.uid())
      AND (SELECT public.current_user_role()) = ANY (
        ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_active_admin())
    OR (
      teacher_id = (SELECT auth.uid())
      AND (SELECT public.current_user_role()) = ANY (
        ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
      )
    )
  );

CREATE POLICY "Permitted department users delete chat sessions"
  ON public.teacher_chat_sessions
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_active_admin())
    OR (
      teacher_id = (SELECT auth.uid())
      AND (SELECT public.current_user_role()) = ANY (
        ARRAY['teacher'::text, 'department_admin'::text, 'super_admin'::text]
      )
    )
  );

-- Teachers directory: keep the private Developer restriction as a restrictive
-- policy, while separating anon read from authenticated admin read.
DROP POLICY IF EXISTS "Admins manage teachers" ON public.teachers;
DROP POLICY IF EXISTS "Public can view active teachers" ON public.teachers;

CREATE POLICY "Anon can view active teachers"
  ON public.teachers
  FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated users can view active teachers or all as admins"
  ON public.teachers
  FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT public.is_admin()));

CREATE POLICY "Admins can insert teachers"
  ON public.teachers
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can update teachers"
  ON public.teachers
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins can delete teachers"
  ON public.teachers
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

COMMIT;

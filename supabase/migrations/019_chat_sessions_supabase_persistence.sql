-- 019: Secure Supabase persistence foundation for Chat, teacher sessions,
-- teacher directives and student inquiries.
-- No localStorage/demo records are imported or modified.

-- Remove every legacy permissive policy found by the production read-only audit.
DROP POLICY IF EXISTS "Authenticated users read chat messages" ON public.class_chat_messages;
DROP POLICY IF EXISTS "Authors or admins delete chat messages" ON public.class_chat_messages;
DROP POLICY IF EXISTS "Users post chat messages as themselves" ON public.class_chat_messages;
DROP POLICY IF EXISTS "Active users can read chat sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Admins manage all chat sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Teachers manage own chat sessions" ON public.teacher_chat_sessions;
DROP POLICY IF EXISTS "Admins delete inquiries" ON public.student_inquiries;
DROP POLICY IF EXISTS "Students create own inquiries" ON public.student_inquiries;
DROP POLICY IF EXISTS "Students read own inquiries; teachers and admins read all" ON public.student_inquiries;
DROP POLICY IF EXISTS "Teachers and admins reply to inquiries" ON public.student_inquiries;
DROP POLICY IF EXISTS "Active users read teacher directives" ON public.teacher_directives;
DROP POLICY IF EXISTS "Teachers create own directives" ON public.teacher_directives;
DROP POLICY IF EXISTS "Teachers or admins delete directives" ON public.teacher_directives;

-- Browser clients receive only the operations needed by the RLS policies.
REVOKE ALL ON TABLE public.class_chat_messages, public.teacher_chat_sessions,
  public.student_inquiries, public.teacher_directives FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, DELETE ON public.class_chat_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_chat_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_inquiries TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.teacher_directives TO authenticated;

-- Chat messages: every new message belongs to a real session. Students may
-- post only while it is live; teachers may also answer in their own closed session.
CREATE POLICY "Active department users read chat messages"
  ON public.class_chat_messages FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('student', 'teacher', 'department_admin', 'super_admin'));

CREATE POLICY "Authenticated users post only into permitted sessions"
  ON public.class_chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND session_id IS NOT NULL
    AND public.current_user_role() IN ('student', 'teacher', 'department_admin', 'super_admin')
    AND EXISTS (
      SELECT 1 FROM public.teacher_chat_sessions s
      WHERE s.id = class_chat_messages.session_id
        AND (
          s.is_active = TRUE
          OR (s.teacher_id = auth.uid() AND public.is_active_teacher_or_admin())
          OR public.is_active_admin()
        )
    )
  );

CREATE POLICY "Authors and department admins delete chat messages"
  ON public.class_chat_messages FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_active_admin());

-- Session visibility is restricted to active department accounts.
CREATE POLICY "Active department users read chat sessions"
  ON public.teacher_chat_sessions FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('student', 'teacher', 'department_admin', 'super_admin'));

CREATE POLICY "Teachers create their own sessions"
  ON public.teacher_chat_sessions FOR INSERT TO authenticated
  WITH CHECK (
    teacher_id = auth.uid()
    AND public.is_active_teacher_or_admin()
  );

CREATE POLICY "Teachers update their own sessions"
  ON public.teacher_chat_sessions FOR UPDATE TO authenticated
  USING (teacher_id = auth.uid() AND public.is_active_teacher_or_admin())
  WITH CHECK (teacher_id = auth.uid() AND public.is_active_teacher_or_admin());

CREATE POLICY "Department admins manage all sessions"
  ON public.teacher_chat_sessions FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Teachers delete their own sessions"
  ON public.teacher_chat_sessions FOR DELETE TO authenticated
  USING (teacher_id = auth.uid() AND public.is_active_teacher_or_admin());

-- Student inquiries: private to their student and active teaching/admin staff.
CREATE POLICY "Students and teaching staff read permitted inquiries"
  ON public.student_inquiries FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_active_teacher_or_admin()
  );

CREATE POLICY "Students create their own inquiries"
  ON public.student_inquiries FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND public.current_user_role() = 'student'
  );

CREATE POLICY "Teaching staff reply to inquiries"
  ON public.student_inquiries FOR UPDATE TO authenticated
  USING (public.is_active_teacher_or_admin())
  WITH CHECK (public.is_active_teacher_or_admin());

CREATE POLICY "Department admins delete inquiries"
  ON public.student_inquiries FOR DELETE TO authenticated
  USING (public.is_active_admin());

-- Teacher directives are visible to active department users, created by
-- authenticated teachers/admins, and removable by their author or admins.
CREATE POLICY "Active department users read directives"
  ON public.teacher_directives FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('student', 'teacher', 'department_admin', 'super_admin'));

CREATE POLICY "Teachers create their own directives"
  ON public.teacher_directives FOR INSERT TO authenticated
  WITH CHECK (teacher_id = auth.uid() AND public.is_active_teacher_or_admin());

CREATE POLICY "Authors and department admins delete directives"
  ON public.teacher_directives FOR DELETE TO authenticated
  USING (teacher_id = auth.uid() OR public.is_active_admin());

-- Derive all displayed identity fields from the authenticated profile. Clients
-- cannot impersonate another sender by supplying names or role labels.
CREATE OR REPLACE FUNCTION public.set_chat_academic_author_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  profile_row public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required.';
  END IF;

  SELECT * INTO profile_row
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'An active profile is required.';
  END IF;

  IF TG_TABLE_NAME = 'class_chat_messages' THEN
    IF NEW.author_id IS DISTINCT FROM auth.uid() OR NEW.session_id IS NULL THEN
      RAISE EXCEPTION 'A chat message must belong to a session and be authored by the signed-in user.';
    END IF;
    NEW.author_name := profile_row.full_name;
    NEW.author_role := CASE
      WHEN profile_row.role IN ('department_admin', 'super_admin') THEN 'admin'
      ELSE profile_row.role
    END;
    IF profile_row.role = 'student' AND NOT EXISTS (
      SELECT 1 FROM public.teacher_chat_sessions s
      WHERE s.id = NEW.session_id AND s.is_active = TRUE
    ) THEN
      RAISE EXCEPTION 'Students can post only while the teacher has an active live session.';
    END IF;
    IF profile_row.role = 'teacher' AND NOT EXISTS (
      SELECT 1 FROM public.teacher_chat_sessions s
      WHERE s.id = NEW.session_id
        AND (s.is_active = TRUE OR s.teacher_id = auth.uid())
    ) THEN
      RAISE EXCEPTION 'Teachers may post only in active sessions or their own sessions.';
    END IF;
  ELSIF TG_TABLE_NAME = 'teacher_chat_sessions' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.teacher_id IS DISTINCT FROM auth.uid()
         OR profile_row.role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
        RAISE EXCEPTION 'Only an active teacher or department administrator can create a session for themselves.';
      END IF;
      NEW.teacher_name := profile_row.full_name;
      NEW.opened_at := COALESCE(NEW.opened_at, now());
      NEW.closed_at := CASE WHEN NEW.is_active THEN NULL ELSE COALESCE(NEW.closed_at, now()) END;
    ELSE
      IF NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
         OR NEW.teacher_name IS DISTINCT FROM OLD.teacher_name THEN
        RAISE EXCEPTION 'Session ownership and creator identity are immutable.';
      END IF;
      NEW.closed_at := CASE WHEN NEW.is_active THEN NULL ELSE COALESCE(NEW.closed_at, now()) END;
    END IF;
  ELSIF TG_TABLE_NAME = 'teacher_directives' THEN
    IF NEW.teacher_id IS DISTINCT FROM auth.uid()
       OR profile_row.role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
      RAISE EXCEPTION 'Only an active teacher or department administrator can publish a directive as themselves.';
    END IF;
    NEW.teacher_name := profile_row.full_name;
    NEW.teacher_role := CASE
      WHEN profile_row.role IN ('department_admin', 'super_admin') THEN 'বিভাগীয় প্রশাসন'
      ELSE 'কোর্স শিক্ষক'
    END;
  ELSIF TG_TABLE_NAME = 'student_inquiries' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.student_id IS DISTINCT FROM auth.uid() OR profile_row.role <> 'student' THEN
        RAISE EXCEPTION 'Students can create inquiries only for their own account.';
      END IF;
      NEW.student_name := profile_row.full_name;
      NEW.roll_number := COALESCE(profile_row.roll_number, '');
      NEW.semester := COALESCE(profile_row.semester, NEW.semester, '');
      NEW.teacher_reply := NULL;
      NEW.replied_by_name := NULL;
      NEW.replied_at := NULL;
      NEW.status := 'pending';
    ELSE
      IF NEW.student_id IS DISTINCT FROM OLD.student_id
         OR NEW.student_name IS DISTINCT FROM OLD.student_name
         OR NEW.roll_number IS DISTINCT FROM OLD.roll_number
         OR NEW.subject IS DISTINCT FROM OLD.subject
         OR NEW.body IS DISTINCT FROM OLD.body THEN
        RAISE EXCEPTION 'Student inquiry identity and original question are immutable.';
      END IF;
      IF NEW.teacher_reply IS DISTINCT FROM OLD.teacher_reply THEN
        IF profile_row.role NOT IN ('teacher', 'department_admin', 'super_admin') THEN
          RAISE EXCEPTION 'Only teaching staff can reply to an inquiry.';
        END IF;
        NEW.replied_by_name := profile_row.full_name;
        NEW.replied_at := CASE WHEN NULLIF(trim(NEW.teacher_reply), '') IS NULL THEN NULL ELSE now() END;
        NEW.status := CASE WHEN NULLIF(trim(NEW.teacher_reply), '') IS NULL THEN 'pending' ELSE 'replied' END;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS class_chat_messages_set_author ON public.class_chat_messages;
CREATE TRIGGER class_chat_messages_set_author
BEFORE INSERT ON public.class_chat_messages
FOR EACH ROW EXECUTE FUNCTION public.set_chat_academic_author_metadata();

DROP TRIGGER IF EXISTS teacher_chat_sessions_set_author ON public.teacher_chat_sessions;
CREATE TRIGGER teacher_chat_sessions_set_author
BEFORE INSERT OR UPDATE ON public.teacher_chat_sessions
FOR EACH ROW EXECUTE FUNCTION public.set_chat_academic_author_metadata();

DROP TRIGGER IF EXISTS teacher_directives_set_author ON public.teacher_directives;
CREATE TRIGGER teacher_directives_set_author
BEFORE INSERT ON public.teacher_directives
FOR EACH ROW EXECUTE FUNCTION public.set_chat_academic_author_metadata();

DROP TRIGGER IF EXISTS student_inquiries_set_author ON public.student_inquiries;
CREATE TRIGGER student_inquiries_set_author
BEFORE INSERT OR UPDATE ON public.student_inquiries
FOR EACH ROW EXECUTE FUNCTION public.set_chat_academic_author_metadata();

REVOKE ALL ON FUNCTION public.set_chat_academic_author_metadata()
  FROM PUBLIC, anon, authenticated, service_role;


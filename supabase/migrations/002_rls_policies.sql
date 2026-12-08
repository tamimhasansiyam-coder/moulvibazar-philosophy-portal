-- ==============================================================================
-- Row Level Security (RLS) Policies
-- Moulvibazar Government College - Philosophy Department Portal
-- ==============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper security function to check if current user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 1. Profiles Policies
-- Public can view active students for academic rosters or directory if authorized
CREATE POLICY "Users can read own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own permitted profile fields" ON public.profiles
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id 
        -- Prevent students from changing role or status
        AND (role = (SELECT role FROM public.profiles WHERE id = auth.uid()))
        AND (status = (SELECT status FROM public.profiles WHERE id = auth.uid()))
    );

CREATE POLICY "Admins have full access to profiles" ON public.profiles
    FOR ALL USING (public.is_admin());

CREATE POLICY "Service role / Registration profile insert" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- 2. Courses Policies
CREATE POLICY "Anyone can view courses" ON public.courses
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage courses" ON public.courses
    FOR ALL USING (public.is_admin());

-- 3. Attendance Settings
CREATE POLICY "Anyone can read attendance settings" ON public.attendance_settings
    FOR SELECT USING (true);

CREATE POLICY "Admins can update attendance settings" ON public.attendance_settings
    FOR ALL USING (public.is_admin());

-- 4. Attendance Sessions
CREATE POLICY "Authenticated users can view attendance sessions" ON public.attendance_sessions
    FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Admins can manage attendance sessions" ON public.attendance_sessions
    FOR ALL USING (public.is_admin());

-- 5. Attendance Records
-- Students can only view their own attendance records
CREATE POLICY "Students can view their own attendance records" ON public.attendance_records
    FOR SELECT USING (auth.uid() = student_id OR public.is_admin());

CREATE POLICY "Only admins can insert or update attendance records" ON public.attendance_records
    FOR ALL USING (public.is_admin());

-- 6. Notices Policies
-- Students and public can view published notices; admins can view all
CREATE POLICY "Public can view published notices" ON public.notices
    FOR SELECT USING (publication_status = 'published' OR public.is_admin());

CREATE POLICY "Only admins can create, update, or delete notices" ON public.notices
    FOR ALL USING (public.is_admin());

-- 7. Notice Comments
CREATE POLICY "Authenticated users can read comments on accessible notices" ON public.notice_comments
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.notices 
            WHERE id = notice_comments.notice_id 
            AND (publication_status = 'published' OR public.is_admin())
        )
    );

CREATE POLICY "Authenticated users can create comments" ON public.notice_comments
    FOR INSERT WITH CHECK (
        auth.uid() = author_id 
        AND EXISTS (
            SELECT 1 FROM public.notices 
            WHERE id = notice_comments.notice_id 
            AND publication_status = 'published'
        )
    );

CREATE POLICY "Users can update or delete own comments; admins can moderate all" ON public.notice_comments
    FOR UPDATE USING (auth.uid() = author_id OR public.is_admin());

CREATE POLICY "Users can delete own comments; admins can delete any" ON public.notice_comments
    FOR DELETE USING (auth.uid() = author_id OR public.is_admin());

-- 8. Study Materials
CREATE POLICY "Anyone can view published study materials" ON public.study_materials
    FOR SELECT USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins can manage study materials" ON public.study_materials
    FOR ALL USING (public.is_admin());

-- 9. Class Routines
CREATE POLICY "Anyone can view published routines" ON public.class_routines
    FOR SELECT USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins can manage class routines" ON public.class_routines
    FOR ALL USING (public.is_admin());

-- 10. Class Chat Messages
CREATE POLICY "Authenticated users can read chat messages" ON public.class_chat_messages
    FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can post chat messages" ON public.class_chat_messages
    FOR INSERT WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Users can delete their own messages, admins can moderate any" ON public.class_chat_messages
    FOR DELETE USING (auth.uid() = author_id OR public.is_admin());

-- 11. Audit Logs
CREATE POLICY "Only admins can view audit logs" ON public.audit_logs
    FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can create audit logs" ON public.audit_logs
    FOR INSERT WITH CHECK (public.is_admin());

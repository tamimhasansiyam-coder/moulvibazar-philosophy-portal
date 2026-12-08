-- ==============================================================================
-- Moulvibazar Government College - Philosophy Department Portal Database Schema
-- মৌলভীবাজার সরকারি কলেজ - দর্শন বিভাগ পোর্টাল
-- ==============================================================================

-- 1. Profiles Table (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    roll_number TEXT,
    reg_number TEXT,
    session TEXT,
    batch TEXT,
    semester TEXT,
    department TEXT DEFAULT 'দর্শন বিভাগ',
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    guardian_phone TEXT,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Unique constraint for active students' roll number per session
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_roll_session ON public.profiles(roll_number, session) 
WHERE roll_number IS NOT NULL AND roll_number != '';

-- 2. Courses Table
CREATE TABLE IF NOT EXISTS public.courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    semester TEXT NOT NULL,
    credits NUMERIC(3, 1) DEFAULT 3.0,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Attendance Settings Table
CREATE TABLE IF NOT EXISTS public.attendance_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    late_credit_weight NUMERIC(3, 2) NOT NULL DEFAULT 0.50 CHECK (late_credit_weight >= 0.0 AND late_credit_weight <= 1.0),
    min_attendance_threshold INTEGER NOT NULL DEFAULT 75 CHECK (min_attendance_threshold BETWEEN 0 AND 100),
    department_name TEXT NOT NULL DEFAULT 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
    head_of_department TEXT DEFAULT 'বিভাগীয় প্রধান',
    contact_email TEXT DEFAULT 'philosophy.mgc@gmail.com',
    contact_phone TEXT DEFAULT '+8801700000000',
    updated_by UUID REFERENCES public.profiles(id),
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Attendance Sessions Table
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_date DATE NOT NULL,
    course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
    course_title TEXT NOT NULL,
    semester TEXT NOT NULL,
    start_time TEXT NOT NULL,
    creator_id UUID REFERENCES public.profiles(id),
    late_credit_rule NUMERIC(3, 2) NOT NULL DEFAULT 0.50,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Attendance Records Table
CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent')),
    recorded_by UUID REFERENCES public.profiles(id),
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT uq_session_student UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_student ON public.attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_session ON public.attendance_records(session_id);

-- 6. Notices Table
CREATE TABLE IF NOT EXISTS public.notices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    author_id UUID NOT NULL REFERENCES public.profiles(id),
    author_name TEXT NOT NULL,
    is_important BOOLEAN DEFAULT false,
    publication_status TEXT NOT NULL DEFAULT 'published' CHECK (publication_status IN ('published', 'draft')),
    attachment_url TEXT,
    attachment_name TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notices_status ON public.notices(publication_status, created_at DESC);

-- 7. Notice Comments Table
CREATE TABLE IF NOT EXISTS public.notice_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notice_id UUID NOT NULL REFERENCES public.notices(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL DEFAULT 'student',
    comment_body TEXT NOT NULL CHECK (length(trim(comment_body)) > 0),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comments_notice ON public.notice_comments(notice_id, created_at ASC);

-- 8. Study Materials Table
CREATE TABLE IF NOT EXISTS public.study_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    course_code TEXT NOT NULL,
    course_title TEXT NOT NULL,
    semester TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size TEXT,
    file_type TEXT DEFAULT 'application/pdf',
    is_published BOOLEAN DEFAULT true,
    uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
    uploader_name TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. Class Routines Table
CREATE TABLE IF NOT EXISTS public.class_routines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    day_of_week TEXT NOT NULL CHECK (day_of_week IN ('শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার')),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    course_code TEXT NOT NULL,
    course_title TEXT NOT NULL,
    teacher_name TEXT NOT NULL,
    room_number TEXT NOT NULL,
    semester TEXT NOT NULL,
    is_published BOOLEAN DEFAULT true,
    author_id UUID NOT NULL REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. Class Chat Messages Table
CREATE TABLE IF NOT EXISTS public.class_chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL DEFAULT 'student',
    body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 1000),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_created ON public.class_chat_messages(created_at DESC);

-- 11. Audit Logs Table
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES public.profiles(id),
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

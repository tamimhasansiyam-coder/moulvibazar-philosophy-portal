-- ==============================================================================
-- Moulvibazar Government College - Philosophy Department Seed Data
-- মৌলভীবাজার সরকারি কলেজ - দর্শন বিভাগ
-- ==============================================================================

-- 1. Courses
INSERT INTO public.courses (id, code, title, semester, credits) VALUES
('c0000000-0000-0000-0000-000000000001', 'PHIL-101', 'দর্শনের ভূমিকা (Introduction to Philosophy)', '১ম বর্ষ / ১ম সেমিস্টার', 4.0),
('c0000000-0000-0000-0000-000000000002', 'PHIL-102', 'যুক্তিবিদ্যা (Introduction to Logic)', '১ম বর্ষ / ২য় সেমিস্টার', 4.0),
('c0000000-0000-0000-0000-000000000003', 'PHIL-201', 'পাশ্চাত্য দর্শনের ইতিহাস: প্রাচীন ও মধ্যযুগ', '২য় বর্ষ / ৩য় সেমিস্টার', 4.0),
('c0000000-0000-0000-0000-000000000004', 'PHIL-202', 'নীতিবিদ্যা (General Ethics)', '২য় বর্ষ / ৪র্থ সেমিস্টার', 4.0),
('c0000000-0000-0000-0000-000000000005', 'PHIL-301', 'মুসলিম দর্শন ও সংস্কৃতি', '৩য় বর্ষ / ৫ম সেমিস্টার', 4.0),
('c0000000-0000-0000-0000-000000000006', 'PHIL-401', 'সমকালীন পাশ্চাত্য দর্শন ও জ্ঞানতত্ত্ব', '৪র্থ বর্ষ / ৭ম সেমিস্টার', 4.0)
ON CONFLICT (code) DO NOTHING;

-- 2. Attendance Settings
INSERT INTO public.attendance_settings (id, late_credit_weight, min_attendance_threshold, department_name, head_of_department, contact_email, contact_phone)
VALUES (
    'b0000000-0000-0000-0000-000000000001',
    0.50,
    75,
    'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
    'বিভাগীয় প্রধান, দর্শন বিভাগ',
    'philosophy.mgc@gmail.com',
    '+8801712345678'
)
ON CONFLICT (id) DO NOTHING;

-- 3. Initial Notices
INSERT INTO public.notices (id, title, body, author_id, author_name, is_important, publication_status, attachment_url, attachment_name) VALUES
(
    'd0000000-0000-0000-0000-000000000001',
    '২০২৩-২০২৪ শিক্ষাবর্ষের ক্লাস শুরু ও নিয়মিত উপস্থিতি সংক্রান্ত নির্দেশনা',
    'মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগের সকল বর্ষ ও সেমিস্টারের শিক্ষার্থীদের অবগতির জন্য জানানো যাচ্ছে যে, আগামী রবিবার থেকে সকল বর্ষের নিয়মিত ক্লাস নির্ধারিত রুটিন মোতাবেক শুরু হবে। শিক্ষার্থীদের ক্লাসে শতকরা ৭৫ ভাগ উপস্থিতি নিশ্চিত করা বাধ্যতামূলক। উপস্থিতি সংক্রান্ত সার্বিক অগ্রগতি এই পোর্টালে নিয়মিত হালনাগাদ করা হবে।',
    'a0000000-0000-0000-0000-000000000001',
    'বিভাগীয় প্রধান',
    true,
    'published',
    '#',
    'class_guidelines_2026.pdf'
),
(
    'd0000000-0000-0000-0000-000000000002',
    'সেমিস্টার ইনকোর্স পরীক্ষা ও অ্যাসাইনমেন্ট জমাদানের তারিখ ঘোষণা',
    'দর্শন বিভাগের ২য় ও ৩য় বর্ষের শিক্ষার্থীদের অবহিত করা যাচ্ছে যে, আগামী মাসের দ্বিতীয় সপ্তাহে ইনকোর্স পরীক্ষা অনুষ্ঠিত হবে। সংশ্লিষ্ট কোর্সের অ্যাসাইনমেন্ট উল্লেখিত তারিখের মধ্যে নিজ নিজ কোর্স শিক্ষকের কাছে জমা দেওয়ার নির্দেশ প্রদান করা হলো।',
    'a0000000-0000-0000-0000-000000000001',
    'পরীক্ষা উপ-কমিটি, দর্শন বিভাগ',
    false,
    'published',
    null,
    null
)
ON CONFLICT (id) DO NOTHING;

-- The seed runner uses the trusted postgres connection. Supply the disposable
-- bootstrap Developer identity only while the author-enforcing trigger runs.
-- This does not create an Auth session or change any stored account data.
SELECT set_config(
  'request.jwt.claim.sub',
  'a0000000-0000-0000-0000-000000000001',
  false
);

-- 4. Initial Class Routines
INSERT INTO public.class_routines (id, day_of_week, start_time, end_time, course_code, course_title, teacher_name, room_number, semester, is_published, author_id) VALUES
('e0000000-0000-0000-0000-000000000001', 'রবিবার', '১০:০০', '১১:০০', 'PHIL-101', 'দর্শনের ভূমিকা', 'প্রভাষক, দর্শন বিভাগ', 'কক্ষ ২০৪ (কলা ভবন)', '১ম বর্ষ / ১ম সেমিস্টার', true, 'a0000000-0000-0000-0000-000000000001'),
('e0000000-0000-0000-0000-000000000002', 'রবিবার', '১১:০০', '১২:০০', 'PHIL-201', 'পাশ্চাত্য দর্শনের ইতিহাস', 'সহকারী অধ্যাপক, দর্শন বিভাগ', 'কক্ষ ২০৫ (কলা ভবন)', '২য় বর্ষ / ৩য় সেমিস্টার', true, 'a0000000-0000-0000-0000-000000000001'),
('e0000000-0000-0000-0000-000000000003', 'সোমবার', '১০:০০', '১১:০০', 'PHIL-102', 'যুক্তিবিদ্যা', 'সহযোগী অধ্যাপক, দর্শন বিভাগ', 'কক্ষ ২০৪ (কলা ভবন)', '১ম বর্ষ / ২য় সেমিস্টার', true, 'a0000000-0000-0000-0000-000000000001'),
('e0000000-0000-0000-0000-000000000004', 'মঙ্গলবার', '১১:০০', '১২:০০', 'PHIL-301', 'মুসলিম দর্শন ও সংস্কৃতি', 'বিভাগীয় প্রধান', 'কক্ষ ২০৪ (কলা ভবন)', '৩য় বর্ষ / ৫ম সেমিস্টার', true, 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Clear the synthetic claim immediately after the protected seed operation.
SELECT set_config('request.jwt.claim.sub', '', false);


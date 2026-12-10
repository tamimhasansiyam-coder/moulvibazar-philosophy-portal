\set offset random(0, 650)
BEGIN;
SELECT set_config('request.jwt.claim.sub', :'developer_id', TRUE);
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
SELECT count(*) FROM public.get_student_management_page(
  NULL, 'LOAD-CONCURRENT-2026', '১ম বর্ষ', 50, :offset
);
SELECT count(*) FROM public.get_attendance_report(
  'LOAD-CONCURRENT-2026', '১ম বর্ষ', :'course_id', NULL, 50, :offset
);
SELECT count(*) FROM public.get_attendance_session_summaries(
  ARRAY(SELECT id FROM public.attendance_sessions WHERE course_id = :'course_id'::UUID)
);
COMMIT;

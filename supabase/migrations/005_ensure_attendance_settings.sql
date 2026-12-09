-- Ensure the portal has one settings row before teacher management is used.
-- Does not overwrite or modify any existing department settings.
INSERT INTO public.attendance_settings (
  late_credit_weight,
  min_attendance_threshold,
  department_name,
  head_of_department,
  contact_email,
  contact_phone
)
SELECT
  0.50,
  75,
  'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
  'বিভাগীয় প্রধান, দর্শন বিভাগ',
  'philosophy.mgc@gmail.com',
  '+8801712345678'
WHERE NOT EXISTS (
  SELECT 1 FROM public.attendance_settings
);

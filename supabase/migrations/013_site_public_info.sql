-- Editable public department identity and footer content.
CREATE TABLE IF NOT EXISTS public.site_public_info (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  department_title TEXT NOT NULL DEFAULT 'দর্শন বিভাগ',
  institution_description TEXT NOT NULL DEFAULT 'মৌলভীবাজার সরকারি কলেজ, কুসুমবাগ, মৌলভীবাজার - ৩২০০, সিলেট বিভাগ, বাংলাদেশ। জাতীয় বিশ্ববিদ্যালয়ের অধিভুক্ত ঐতিহ্যবাহী সর্বোচ্চ বিদ্যাপীঠ।',
  portal_tagline TEXT NOT NULL DEFAULT 'ডিজিটাল অ্যাকাডেমিক উপস্থিতি ও ব্যবস্থাপনা পোর্টাল',
  contact_address TEXT NOT NULL DEFAULT 'দর্শন ভবন (কক্ষ ২০৪), মৌলভীবাজার সরকারি কলেজ',
  office_phone TEXT NOT NULL DEFAULT '+৮৮০ ১৭১২৩ ৪৫৬৭৮ (অফিস)',
  public_email TEXT NOT NULL DEFAULT 'philosophy.mgc@gmail.com',
  college_code TEXT NOT NULL DEFAULT '৩২০১ · জাতীয় বিশ্ববিদ্যালয়',
  academic_policy TEXT NOT NULL DEFAULT 'জাতীয় বিশ্ববিদ্যালয়ের নিয়ম অনুযায়ী পরীক্ষায় অংশগ্রহণের জন্য ন্যূনতম ৭৫% ক্লাসে উপস্থিতি বাধ্যতামূলক। কোনো কারণে উপস্থিতি ৬০% এর নিচে নামলে নন-কলেজিয়েট বা ডিস-কলেজিয়েট হিসেবে গণ্য হবে।',
  office_hours TEXT NOT NULL DEFAULT 'রবিবার থেকে বৃহস্পতিবার, সকাল ৯:০০ টা হতে বিকাল ৪:০০ টা পর্যন্ত।',
  copyright_text TEXT NOT NULL DEFAULT 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ। সর্বস্বত্ব সংরক্ষিত।',
  privacy_label TEXT NOT NULL DEFAULT 'গোপনীয়তা নীতি',
  privacy_url TEXT NOT NULL DEFAULT '',
  terms_label TEXT NOT NULL DEFAULT 'ব্যবহারবিধি',
  terms_url TEXT NOT NULL DEFAULT '',
  help_label TEXT NOT NULL DEFAULT 'সহায়তা ডেস্ক',
  help_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.site_public_info (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_public_info ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read site public info" ON public.site_public_info;
CREATE POLICY "Public can read site public info"
ON public.site_public_info FOR SELECT TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can update site public info" ON public.site_public_info;
CREATE POLICY "Admins can update site public info"
ON public.site_public_info FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

GRANT SELECT ON public.site_public_info TO anon, authenticated;
GRANT UPDATE (
  department_title, institution_description, portal_tagline, contact_address,
  office_phone, public_email, college_code, academic_policy, office_hours,
  copyright_text, privacy_label, privacy_url, terms_label, terms_url,
  help_label, help_url, updated_at, updated_by
) ON public.site_public_info TO authenticated;

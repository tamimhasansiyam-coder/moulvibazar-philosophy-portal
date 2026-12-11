import React, { useEffect, useState } from 'react';
import { Mail, Phone, MapPin, Building, GraduationCap, ShieldCheck, ChevronDown } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type PublicInfo = {
  department_title: string;
  institution_description: string;
  portal_tagline: string;
  contact_address: string;
  office_phone: string;
  public_email: string;
  college_code: string;
  academic_policy: string;
  office_hours: string;
  copyright_text: string;
  privacy_label: string;
  privacy_url: string;
  terms_label: string;
  terms_url: string;
  help_label: string;
  help_url: string;
};

const defaults: PublicInfo = {
  department_title: 'দর্শন বিভাগ',
  institution_description: 'মৌলভীবাজার সরকারি কলেজ, কুসুমবাগ, মৌলভীবাজার - ৩২০০, সিলেট বিভাগ, বাংলাদেশ। জাতীয় বিশ্ববিদ্যালয়ের অধিভুক্ত ঐতিহ্যবাহী সর্বোচ্চ বিদ্যাপীঠ।',
  portal_tagline: 'ডিজিটাল অ্যাকাডেমিক উপস্থিতি ও ব্যবস্থাপনা পোর্টাল',
  contact_address: 'দর্শন ভবন (কক্ষ ২০৪), মৌলভীবাজার সরকারি কলেজ',
  office_phone: '+৮৮০ ১৭১২৩ ৪৫৬৭৮ (অফিস)',
  public_email: 'philosophy.mgc@gmail.com',
  college_code: '৩২০১ · জাতীয় বিশ্ববিদ্যালয়',
  academic_policy: 'জাতীয় বিশ্ববিদ্যালয়ের নিয়ম অনুযায়ী পরীক্ষায় অংশগ্রহণের জন্য ন্যূনতম ৭৫% ক্লাসে উপস্থিতি বাধ্যতামূলক। কোনো কারণে উপস্থিতি ৬০% এর নিচে নামলে নন-কলেজিয়েট বা ডিস-কলেজিয়েট হিসেবে গণ্য হবে।',
  office_hours: 'রবিবার থেকে বৃহস্পতিবার, সকাল ৯:০০ টা হতে বিকাল ৪:০০ টা পর্যন্ত।',
  copyright_text: 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ। সর্বস্বত্ব সংরক্ষিত।',
  privacy_label: 'গোপনীয়তা নীতি', privacy_url: '',
  terms_label: 'ব্যবহারবিধি', terms_url: '',
  help_label: 'সহায়তা ডেস্ক', help_url: '',
};

export const Footer: React.FC = () => {
  const [info, setInfo] = useState<PublicInfo>(defaults);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let mounted = true;
    const applyPublicInfo = (data: Partial<PublicInfo>) => {
      if (mounted) setInfo((previous) => ({ ...previous, ...data }));
    };

    const loadPublicInfo = async () => {
      const { data, error } = await client
        .from('site_public_info')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (!error && data) applyPublicInfo(data);
    };

    const handleLocalUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<Partial<PublicInfo>>;
      if (customEvent.detail) applyPublicInfo(customEvent.detail);
      else void loadPublicInfo();
    };

    window.addEventListener('site-public-info-updated', handleLocalUpdate);
    void loadPublicInfo();

    const channel = client
      .channel('site-public-info-footer')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'site_public_info',
        filter: 'id=eq.1',
      }, (payload) => applyPublicInfo(payload.new as Partial<PublicInfo>))
      .subscribe();

    return () => {
      mounted = false;
      window.removeEventListener('site-public-info-updated', handleLocalUpdate);
      void client.removeChannel(channel);
    };
  }, []);

  const renderLink = (label: string, url: string) => url.trim()
    ? <a href={url} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">{label}</a>
    : <span>{label}</span>;

  const contactDetails = (
    <ul className="space-y-2 text-xs text-stone-300">
      <li className="flex items-start gap-2.5"><MapPin className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" /><span>{info.contact_address}</span></li>
      <li className="flex items-center gap-2.5"><Phone className="w-4 h-4 text-emerald-300 shrink-0" /><span>{info.office_phone}</span></li>
      <li className="flex items-center gap-2.5"><Mail className="w-4 h-4 text-emerald-300 shrink-0" /><span>{info.public_email}</span></li>
      <li className="flex items-center gap-2.5"><Building className="w-4 h-4 text-emerald-300 shrink-0" /><span>কলেজ কোড: {info.college_code}</span></li>
    </ul>
  );

  const policyDetails = (
    <>
      <p className="text-xs text-stone-300 leading-relaxed">{info.academic_policy}</p>
      <div className="mt-2 text-xs text-emerald-300 bg-stone-800/80 p-2 rounded-lg border border-stone-700/60">
        অফিস সময়: {info.office_hours}
      </div>
    </>
  );

  return (
    <footer className="bg-stone-900 text-stone-300 mt-10 md:mt-12 border-t border-stone-800 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8">
        <div className="hidden md:grid md:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 text-white font-bold text-lg font-serif-bn">
              <GraduationCap className="w-6 h-6 text-emerald-300" />
              <span>{info.department_title}</span>
            </div>
            <p className="text-stone-300 text-xs font-semibold">মৌলভীবাজার সরকারি কলেজ</p>
            <p className="text-stone-300 text-xs leading-relaxed">{info.institution_description}</p>
            <div className="pt-1 text-xs text-stone-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>{info.portal_tagline}</span>
            </div>
          </div>
          <div className="space-y-2.5">
            <h4 className="text-stone-100 font-semibold font-serif-bn text-base">যোগাযোগ ও তথ্য</h4>
            {contactDetails}
          </div>
          <div className="space-y-2.5">
            <h4 className="text-stone-100 font-semibold font-serif-bn text-base">অ্যাকাডেমিক নীতিমালা</h4>
            {policyDetails}
          </div>
        </div>

        <div className="md:hidden space-y-2">
          <div className="flex items-center gap-2 text-white font-bold font-serif-bn">
            <GraduationCap className="w-5 h-5 text-emerald-300" />
            <span>{info.department_title}</span>
          </div>
          <p className="text-stone-300 text-[11px] leading-relaxed">{info.portal_tagline}</p>
          <details className="group border-t border-stone-800 pt-2">
            <summary className="list-none flex items-center justify-between gap-3 text-xs font-semibold text-stone-200 cursor-pointer">
              যোগাযোগ ও তথ্য
              <ChevronDown className="w-4 h-4 text-emerald-300 transition-transform group-open:rotate-180" />
            </summary>
            <div className="pt-3">{contactDetails}</div>
          </details>
          <details className="group border-t border-stone-800 pt-2">
            <summary className="list-none flex items-center justify-between gap-3 text-xs font-semibold text-stone-200 cursor-pointer">
              অ্যাকাডেমিক নীতিমালা
              <ChevronDown className="w-4 h-4 text-emerald-300 transition-transform group-open:rotate-180" />
            </summary>
            <div className="pt-3">{policyDetails}</div>
          </details>
        </div>

        <div className="mt-5 md:mt-7 pt-4 border-t border-stone-800 flex flex-col sm:flex-row items-center justify-between text-[11px] text-stone-300 gap-3">
          <div className="text-center sm:text-left">© {new Date().getFullYear()} {info.copyright_text}</div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-2 text-stone-300">
            {renderLink(info.privacy_label, info.privacy_url)}
            <span aria-hidden="true">·</span>
            {renderLink(info.terms_label, info.terms_url)}
            <span aria-hidden="true">·</span>
            {renderLink(info.help_label, info.help_url)}
          </div>
        </div>
      </div>
    </footer>
  );
};

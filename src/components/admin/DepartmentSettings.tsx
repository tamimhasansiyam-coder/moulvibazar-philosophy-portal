import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { Settings, Save, AlertCircle, CheckCircle2, ShieldCheck, BookOpen, CalendarDays, ClipboardCheck, Layers3 } from 'lucide-react';

interface DepartmentSettingsProps {
  currentUser: UserProfile;
}

export const DepartmentSettings: React.FC<DepartmentSettingsProps> = ({ currentUser }) => {
  const [settingsId, setSettingsId] = useState('');
  const [lateCredit, setLateCredit] = useState(0.5);
  const [minThreshold, setMinThreshold] = useState(75);
  const [publicInfo, setPublicInfo] = useState({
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
  });
  const [savingPublicInfo, setSavingPublicInfo] = useState(false);
  const [summary, setSummary] = useState<{ courses: number | null; sessions: number | null; offerings: number | null; classes: number | null }>({ courses: null, sessions: null, offerings: null, classes: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadSettings = async () => {
      if (!supabase) {
        if (mounted) {
          setMessage({ text: 'Supabase সংযোগ পাওয়া যায়নি। সেটিংস লোড করা সম্ভব হয়নি।', type: 'error' });
          setLoading(false);
        }
        return;
      }
      const { error: initializeError } = await supabase.rpc('ensure_department_settings');
      if (initializeError) {
        if (mounted) {
          setMessage({ text: 'বিভাগীয় সেটিংস প্রস্তুত করা যায়নি: ' + initializeError.message, type: 'error' });
          setLoading(false);
        }
        return;
      }
      const { data, error } = await supabase
        .from('attendance_settings')
        .select('id,late_credit_weight,min_attendance_threshold')
        .limit(1)
        .maybeSingle();
      const { data: publicData, error: publicError } = await supabase
        .from('site_public_info').select('*').eq('id', 1).maybeSingle();
      if (publicData) setPublicInfo((previous) => ({ ...previous, ...publicData }));
      const [courseCount, sessionCount, offeringCount, classCount] = await Promise.all([
        supabase.from('courses').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('academic_sessions').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('course_offerings').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('attendance_sessions').select('id', { count: 'exact', head: true }),
      ]);
      if (mounted) setSummary({ courses: courseCount.error ? null : courseCount.count ?? 0, sessions: sessionCount.error ? null : sessionCount.count ?? 0, offerings: offeringCount.error ? null : offeringCount.count ?? 0, classes: classCount.error ? null : classCount.count ?? 0 });
      if (publicError) setMessage({ text: 'ওয়েবসাইটের পরিচিতি লোড হয়নি: ' + publicError.message, type: 'error' });
      if (!mounted) return;
      if (error) {
        setMessage({ text: 'বিভাগীয় সেটিংস লোড হয়নি: ' + error.message, type: 'error' });
      } else if (!data) {
        setMessage({ text: 'বিভাগীয় সেটিংসের রেকর্ড পাওয়া যায়নি। প্রশাসকের সহায়তা প্রয়োজন।', type: 'error' });
      } else {
        setSettingsId(data.id);
        setLateCredit(Number(data.late_credit_weight));
        setMinThreshold(Number(data.min_attendance_threshold));
      }
      setLoading(false);
    };
    void loadSettings();
    return () => { mounted = false; };
  }, []);

  const savePublicInfo = async () => {
    if (!supabase) {
      setMessage({ text: 'ডেটাবেজ সংযোগ পাওয়া যায়নি।', type: 'error' });
      return;
    }
    if (!['admin', 'department_admin', 'super_admin'].includes(currentUser.role)) {
      setMessage({ text: 'শুধুমাত্র বিভাগীয় প্রশাসক ওয়েবসাইটের তথ্য পরিবর্তন করতে পারবেন।', type: 'error' });
      return;
    }
    setSavingPublicInfo(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.from('site_public_info').update({
        department_title: publicInfo.department_title,
        institution_description: publicInfo.institution_description,
        portal_tagline: publicInfo.portal_tagline,
        contact_address: publicInfo.contact_address,
        office_phone: publicInfo.office_phone,
        public_email: publicInfo.public_email,
        college_code: publicInfo.college_code,
        academic_policy: publicInfo.academic_policy,
        office_hours: publicInfo.office_hours,
        copyright_text: publicInfo.copyright_text,
        privacy_label: publicInfo.privacy_label,
        privacy_url: publicInfo.privacy_url,
        terms_label: publicInfo.terms_label,
        terms_url: publicInfo.terms_url,
        help_label: publicInfo.help_label,
        help_url: publicInfo.help_url,
        updated_by: currentUser.id,
        updated_at: new Date().toISOString(),
      }).eq('id', 1).select('id,department_title,portal_tagline,updated_at').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('তথ্য আপডেট হয়নি। আপনার প্রশাসনিক অনুমতি যাচাই করুন।');
      const { data: refreshed, error: refreshError } = await supabase.from('site_public_info').select('*').eq('id', 1).single();
      if (refreshError) throw refreshError;
      setPublicInfo((previous) => ({ ...previous, ...refreshed }));
      window.dispatchEvent(new CustomEvent('site-public-info-updated', { detail: refreshed }));
      setMessage({ text: 'ওয়েবসাইটের তথ্য সংরক্ষিত হয়েছে।', type: 'success' });
    } catch (error) {
      setMessage({ text: 'ওয়েবসাইটের তথ্য সংরক্ষণ হয়নি: ' + (error instanceof Error ? error.message : 'অজানা সমস্যা'), type: 'error' });
    } finally {
      setSavingPublicInfo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!['admin', 'department_admin', 'super_admin'].includes(currentUser.role)) {
      setMessage({ text: 'শুধুমাত্র প্রশাসক সেটিংস পরিবর্তন করতে পারবেন।', type: 'error' });
      return;
    }
    if (!supabase || !settingsId) {
      setMessage({ text: 'সেটিংস সংরক্ষণের জন্য প্রয়োজনীয় ডেটাবেজ রেকর্ড পাওয়া যায়নি।', type: 'error' });
      return;
    }
    if (!Number.isFinite(Number(lateCredit)) || Number(lateCredit) < 0 || Number(lateCredit) > 1) {
      setMessage({ text: 'দেরিতে উপস্থিতির ক্রেডিট ০ থেকে ১-এর মধ্যে হতে হবে।', type: 'error' });
      return;
    }
    if (!Number.isInteger(Number(minThreshold)) || Number(minThreshold) < 0 || Number(minThreshold) > 100) {
      setMessage({ text: 'সর্বনিম্ন উপস্থিতি ০ থেকে ১০০-এর পূর্ণসংখ্যা হতে হবে।', type: 'error' });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from('attendance_settings')
      .update({
        late_credit_weight: Number(lateCredit),
        min_attendance_threshold: Number(minThreshold),
        updated_by: currentUser.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', settingsId)
      .select('id,late_credit_weight,min_attendance_threshold')
      .maybeSingle();
    setSaving(false);
    if (error) {
      setMessage({ text: 'উপস্থিতি নীতিমালা সংরক্ষণ হয়নি: ' + error.message, type: 'error' });
    } else if (!data) {
      setMessage({ text: 'কোনো সেটিংস আপডেট হয়নি। আপনার প্রশাসনিক অনুমতি যাচাই করুন।', type: 'error' });
    } else {
      setLateCredit(Number(data.late_credit_weight));
      setMinThreshold(Number(data.min_attendance_threshold));
      setMessage({ text: 'উপস্থিতি গণনার নীতিমালা সফলভাবে সংরক্ষিত হয়েছে।', type: 'success' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-emerald-800" />
          <span>বিভাগীয় সেটিংস ও উপস্থিতি নীতিমালা</span>
        </h1>
        <p className="text-xs text-stone-500 mt-1">
          মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগীয় নিয়মাবলি ও অ্যাকাডেমিক পরিমাপক
        </p>
      </div>

      {message && (
        <div className={`p-4 rounded-xl text-xs font-medium flex items-center gap-2.5 ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-stone-800">বিভাগীয় সারসংক্ষেপ</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'সক্রিয় কোর্স', value: summary.courses, icon: BookOpen },
            { label: 'সক্রিয় সেশন', value: summary.sessions, icon: CalendarDays },
            { label: 'সক্রিয় কোর্স বরাদ্দ', value: summary.offerings, icon: Layers3 },
            { label: 'গ্রহণ করা ক্লাস', value: summary.classes, icon: ClipboardCheck },
          ].map((item) => <div key={item.label} className="rounded-xl bg-stone-50 border border-stone-100 p-3">
            <div className="flex items-center justify-between text-stone-500"><span className="text-[11px]">{item.label}</span><item.icon className="w-4 h-4" /></div>
            <div className="text-2xl font-bold text-stone-900 mt-2">{item.value === null ? '—' : item.value.toLocaleString('bn-BD')}</div>
          </div>)}
        </div>
      </section>

      {loading ? (
        <div className="bg-white p-6 rounded-2xl border border-stone-200 text-sm text-stone-500">বিভাগীয় সেটিংস লোড হচ্ছে...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-5">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800 uppercase tracking-wider font-serif-bn border-b border-stone-200 pb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              <span>উপস্থিতি গণনা ও ক্রেডিট নীতিমালা</span>
            </div>
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-stone-800 mb-1.5">দেরিতে উপস্থিতির জন্য ক্রেডিট বরাদ্দ নীতি:</label>
                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                    <input type="radio" name="lateCredit" value={1} checked={Number(lateCredit) === 1} onChange={(e) => setLateCredit(Number(e.target.value))} className="mt-0.5 text-emerald-800" />
                    <div><span className="font-semibold text-stone-900 block">পূর্ণ ক্রেডিট (১০০%)</span><span className="text-stone-500 text-[11px]">দেরিতে উপস্থিত হলেও ১টি পূর্ণ উপস্থিতির সমতুল্য ধরা হবে।</span></div>
                  </label>
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                    <input type="radio" name="lateCredit" value={0.5} checked={Number(lateCredit) === 0.5} onChange={(e) => setLateCredit(Number(e.target.value))} className="mt-0.5 text-emerald-800" />
                    <div><span className="font-semibold text-stone-900 block">অর্ধেক ক্রেডিট (৫০% - প্রস্তাবিত)</span><span className="text-stone-500 text-[11px]">দেরিতে উপস্থিতির জন্য অর্ধেক (০.৫) ক্রেডিট গণনা করা হবে।</span></div>
                  </label>
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                    <input type="radio" name="lateCredit" value={0} checked={Number(lateCredit) === 0} onChange={(e) => setLateCredit(Number(e.target.value))} className="mt-0.5 text-emerald-800" />
                    <div><span className="font-semibold text-stone-900 block">কোনো ক্রেডিট নেই (০%)</span><span className="text-stone-500 text-[11px]">দেরিতে উপস্থিত হলে কোনো উপস্থিতি ক্রেডিট দেওয়া হবে না।</span></div>
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-800 mb-1">পরীক্ষায় অংশগ্রহণের জন্য আবশ্যকীয় সর্বনিম্ন উপস্থিতি (%) :</label>
                <input type="number" min="0" max="100" step="1" value={minThreshold} onChange={(e) => setMinThreshold(Number(e.target.value))} className="w-full sm:w-48 px-3 py-2 border border-stone-300 rounded-lg text-xs" />
                <span className="text-[11px] text-stone-500 block mt-1">প্রাতিষ্ঠানিক নীতিমালা অনুযায়ী উপস্থিতির সীমা নির্ধারণ করুন।</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-stone-100 pt-4">
              <div className="rounded-lg bg-stone-50 p-3"><div className="text-[11px] text-stone-500">দেরিতে উপস্থিতির মূল্য</div><div className="font-bold text-stone-900 mt-1">{Math.round(Number(lateCredit) * 100).toLocaleString('bn-BD')}% ক্রেডিট</div></div>
              <div className="rounded-lg bg-stone-50 p-3"><div className="text-[11px] text-stone-500">ন্যূনতম উপস্থিতি</div><div className="font-bold text-stone-900 mt-1">{Number(minThreshold).toLocaleString('bn-BD')}%</div></div>
              <div className="rounded-lg bg-stone-50 p-3"><div className="text-[11px] text-stone-500">হিসাবের সূত্র</div><div className="font-semibold text-stone-900 mt-1">(উপস্থিতি + দেরি × ক্রেডিট) ÷ মোট ক্লাস × ১০০</div></div>
            </div>
            <div className="flex justify-center border-t border-stone-100 pt-4">
              <button type="submit" disabled={saving || !settingsId} className="py-2.5 px-6 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer">
                <Save className="w-4 h-4" />
                <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'উপস্থিতি নীতিমালা সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-4">
            <div className="text-sm font-bold text-stone-800 border-b border-stone-200 pb-3">ওয়েবসাইটের পরিচিতি ও ফুটার তথ্য</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {([
                ['department_title', 'বিভাগের শিরোনাম'],
                ['portal_tagline', 'পোর্টালের সংক্ষিপ্ত পরিচিতি'],
                ['contact_address', 'যোগাযোগের ঠিকানা'],
                ['office_phone', 'অফিস ফোন'],
                ['public_email', 'প্রকাশিত ইমেইল'],
                ['college_code', 'কলেজ কোড ও অধিভুক্তি'],
                ['office_hours', 'অফিস সময়'],
                ['copyright_text', 'কপিরাইটের লেখা'],
                ['privacy_label', 'গোপনীয়তা নীতির নাম'],
                ['privacy_url', 'গোপনীয়তা নীতির URL'],
                ['terms_label', 'ব্যবহারবিধির নাম'],
                ['terms_url', 'ব্যবহারবিধির URL'],
                ['help_label', 'সহায়তা ডেস্কের নাম'],
                ['help_url', 'সহায়তা ডেস্কের URL'],
              ] as const).map(([key, label]) => (
                <label key={key} className="space-y-1">
                  <span className="block font-medium text-stone-700">{label}</span>
                  <input type={key.endsWith('_url') ? 'url' : key === 'public_email' ? 'email' : 'text'}
                    value={publicInfo[key]} onChange={(event) => setPublicInfo((previous) => ({ ...previous, [key]: event.target.value }))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
                </label>
              ))}
              <label className="sm:col-span-2 space-y-1">
                <span className="block font-medium text-stone-700">কলেজ ও বিভাগের পূর্ণ পরিচিতি</span>
                <textarea rows={3} value={publicInfo.institution_description}
                  onChange={(event) => setPublicInfo((previous) => ({ ...previous, institution_description: event.target.value }))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="block font-medium text-stone-700">অ্যাকাডেমিক নীতিমালা</span>
                <textarea rows={4} value={publicInfo.academic_policy}
                  onChange={(event) => setPublicInfo((previous) => ({ ...previous, academic_policy: event.target.value }))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
              </label>
            </div>
            <div className="flex justify-center border-t border-stone-100 pt-4">
              <button type="button" onClick={() => void savePublicInfo()} disabled={savingPublicInfo || loading}
                className="shrink-0 py-2.5 px-5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold">
                {savingPublicInfo ? 'সংরক্ষণ হচ্ছে...' : 'ওয়েবসাইটের তথ্য সংরক্ষণ করুন'}
              </button>
            </div>
          </div>

        </form>
      )}
    </div>
  );
};

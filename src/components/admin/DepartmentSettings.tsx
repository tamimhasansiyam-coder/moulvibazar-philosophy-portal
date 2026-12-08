import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { Settings, Save, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';

interface DepartmentSettingsProps {
  currentUser: UserProfile;
}

export const DepartmentSettings: React.FC<DepartmentSettingsProps> = ({ currentUser }) => {
  const [settingsId, setSettingsId] = useState('');
  const [lateCredit, setLateCredit] = useState(0.5);
  const [minThreshold, setMinThreshold] = useState(75);
  const [deptName, setDeptName] = useState('দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ');
  const [headName, setHeadName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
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
      const { data, error } = await supabase
        .from('attendance_settings')
        .select('id,late_credit_weight,min_attendance_threshold,department_name,head_of_department,contact_email,contact_phone')
        .limit(1)
        .maybeSingle();
      if (!mounted) return;
      if (error) {
        setMessage({ text: 'বিভাগীয় সেটিংস লোড হয়নি: ' + error.message, type: 'error' });
      } else if (!data) {
        setMessage({ text: 'বিভাগীয় সেটিংসের রেকর্ড পাওয়া যায়নি। প্রশাসকের সহায়তা প্রয়োজন।', type: 'error' });
      } else {
        setSettingsId(data.id);
        setLateCredit(Number(data.late_credit_weight));
        setMinThreshold(Number(data.min_attendance_threshold));
        setDeptName(data.department_name || '');
        setHeadName(data.head_of_department || '');
        setContactEmail(data.contact_email || '');
        setContactPhone(data.contact_phone || '');
      }
      setLoading(false);
    };
    void loadSettings();
    return () => { mounted = false; };
  }, []);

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
    const { error } = await supabase
      .from('attendance_settings')
      .update({
        late_credit_weight: Number(lateCredit),
        min_attendance_threshold: Number(minThreshold),
        department_name: deptName.trim(),
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        updated_by: currentUser.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', settingsId);
    setSaving(false);
    if (error) {
      setMessage({ text: 'সেটিংস সংরক্ষণ হয়নি: ' + error.message, type: 'error' });
    } else {
      setMessage({ text: 'বিভাগীয় সেটিংস Supabase-এ সফলভাবে সংরক্ষিত হয়েছে।', type: 'success' });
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
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-4">
            <div className="text-sm font-bold text-stone-800 uppercase tracking-wider font-serif-bn border-b border-stone-200 pb-3">বিভাগীয় প্রাতিষ্ঠানিক তথ্য</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">বিভাগের নাম:</label>
                <input type="text" required value={deptName} onChange={(e) => setDeptName(e.target.value)} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">বিভাগীয় প্রধানের নাম:</label>
                <input type="text" value={headName} readOnly className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-stone-100 text-stone-500" />
                <p className="text-[11px] text-stone-500 mt-1">নাম পরিবর্তন করতে “শিক্ষক ও বিভাগীয় প্রধান ব্যবস্থাপনা” পৃষ্ঠায় যান।</p>
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">বিভাগীয় ইমেইল:</label>
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">অফিস মোবাইল/ফোন:</label>
                <input type="text" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving || !settingsId} className="py-2.5 px-6 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer">
              <Save className="w-4 h-4" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

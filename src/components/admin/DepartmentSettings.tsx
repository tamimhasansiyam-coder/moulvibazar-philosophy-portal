import React, { useState } from 'react';
import { dbStore } from '../../lib/db/store';
import { UserProfile } from '../../types';
import { toBengaliNumber } from '../../lib/utils/bengali';
import { Settings, Save, AlertCircle, CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';

interface DepartmentSettingsProps {
  currentUser: UserProfile;
}

export const DepartmentSettings: React.FC<DepartmentSettingsProps> = () => {
  const settings = dbStore.getSettings();

  const [lateCredit, setLateCredit] = useState(settings.late_credit_weight);
  const [minThreshold, setMinThreshold] = useState(settings.min_attendance_threshold);
  const [deptName, setDeptName] = useState(settings.department_name);
  const [headName, setHeadName] = useState(settings.head_of_department || '');
  const [contactEmail, setContactEmail] = useState(settings.contact_email || '');
  const [contactPhone, setContactPhone] = useState(settings.contact_phone || '');

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const success = dbStore.updateSettings({
      late_credit_weight: Number(lateCredit),
      min_attendance_threshold: Number(minThreshold),
      department_name: deptName,
      head_of_department: headName,
      contact_email: contactEmail,
      contact_phone: contactPhone,
    });

    if (success) {
      setMessage({ text: 'বিভাগীয় সেটিংস সফলভাবে সংরক্ষিত হয়েছে।', type: 'success' });
      setTimeout(() => setMessage(null), 2500);
    } else {
      setMessage({ text: 'সেটিংস সংরক্ষণে ব্যর্থ হয়েছে।', type: 'error' });
    }
  };

  const handleResetData = () => {
    if (confirm('সতর্কতা: এটি দর্শন বিভাগের ডেমো ডেটাবেজ পুনরায় প্রারম্ভিক অবস্থায় ফিরিয়ে আনবে। আপনি কি এগিয়ে যেতে চান?')) {
      dbStore.resetToDefault();
      setMessage({ text: 'ডেটাবেজ সফলভাবে রিসেট করা হয়েছে।', type: 'success' });
      setTimeout(() => window.location.reload(), 1000);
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Attendance Rules Card */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-stone-800 uppercase tracking-wider font-serif-bn border-b border-stone-200 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-800" />
            <span>উপস্থিতি গণনা ও ক্রেডিট নীতিমালা</span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Late Credit Policy Selector */}
            <div>
              <label className="block font-semibold text-stone-800 mb-1.5">
                দেরিতে উপস্থিতির জন্য ক্রেডিট বরাদ্দ নীতি:
              </label>
              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                  <input
                    type="radio"
                    name="lateCredit"
                    value={1.0}
                    checked={Number(lateCredit) === 1.0}
                    onChange={(e) => setLateCredit(Number(e.target.value))}
                    className="mt-0.5 text-emerald-800"
                  />
                  <div>
                    <span className="font-semibold text-stone-900 block">
                      পূর্ণ ক্রেডিট (১০০%)
                    </span>
                    <span className="text-stone-500 text-[11px]">
                      দেরিতে উপস্থিত হলেও তাকে ১টি পূর্ণ উপস্থিতির সমতুল্য ধরা হবে।
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                  <input
                    type="radio"
                    name="lateCredit"
                    value={0.50}
                    checked={Number(lateCredit) === 0.50}
                    onChange={(e) => setLateCredit(Number(e.target.value))}
                    className="mt-0.5 text-emerald-800"
                  />
                  <div>
                    <span className="font-semibold text-stone-900 block">
                      অর্ধেক ক্রেডিট (৫০% - প্রস্তাবিত)
                    </span>
                    <span className="text-stone-500 text-[11px]">
                      দেরিতে উপস্থিতির জন্য অর্ধেক (০.৫) ক্রেডিট গণনা করা হবে।
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer">
                  <input
                    type="radio"
                    name="lateCredit"
                    value={0.0}
                    checked={Number(lateCredit) === 0.0}
                    onChange={(e) => setLateCredit(Number(e.target.value))}
                    className="mt-0.5 text-emerald-800"
                  />
                  <div>
                    <span className="font-semibold text-stone-900 block">
                      কোনো ক্রেডিট নেই (০%)
                    </span>
                    <span className="text-stone-500 text-[11px]">
                      দেরিতে উপস্থিত হলে তাকে উপস্থিতির কোনো ক্রেডিট প্রদান করা হবে না (অনুপস্থিত হিসেবে গণ্য)।
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Minimum Threshold */}
            <div>
              <label className="block font-semibold text-stone-800 mb-1">
                পরীক্ষায় অংশগ্রহণের জন্য আবশ্যকীয় সর্বনিম্ন উপস্থিতি (%) :
              </label>
              <input
                type="number"
                min="50"
                max="100"
                value={minThreshold}
                onChange={(e) => setMinThreshold(Number(e.target.value))}
                className="w-full sm:w-48 px-3 py-2 border border-stone-300 rounded-lg text-xs"
              />
              <span className="text-[11px] text-stone-500 block mt-1">
                জাতীয় বিশ্ববিদ্যালয়ের প্রচলিত নিয়ম অনুযায়ী সাধারণত ৭৫% উপস্থিতি আবশ্যক।
              </span>
            </div>
          </div>
        </div>

        {/* Institutional Contact Information */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-4">
          <div className="text-sm font-bold text-stone-800 uppercase tracking-wider font-serif-bn border-b border-stone-200 pb-3">
            বিভাগীয় প্রাতিষ্ঠানিক তথ্য
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">বিভাগের নাম:</label>
              <input
                type="text"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">বিভাগীয় প্রধানের নাম:</label>
              <input
                type="text"
                value={headName}
                readOnly
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-stone-100 text-stone-500"
              />
              <p className="text-[11px] text-stone-500 mt-1">নাম পরিবর্তন করতে “শিক্ষক ও বিভাগীয় প্রধান ব্যবস্থাপনা” পৃষ্ঠায় যান।</p>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">বিভাগীয় ইমেইল:</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">অফিস মোবাইল/ফোন:</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={handleResetData}
            className="py-2.5 px-4 text-xs text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ডেমো ডেটাবেজ রিসেট করুন</span>
          </button>

          <button
            type="submit"
            className="py-2.5 px-6 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>সেটিংস সংরক্ষণ করুন</span>
          </button>
        </div>
      </form>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save, Settings } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';

interface TeacherGeneralSettingsProps {
  currentUser: UserProfile;
}

type GeneralSettings = {
  contact_address: string;
  office_phone: string;
  public_email: string;
  office_hours: string;
  help_label: string;
  help_url: string;
};

const emptySettings: GeneralSettings = {
  contact_address: '',
  office_phone: '',
  public_email: '',
  office_hours: '',
  help_label: 'সহায়তা ডেস্ক',
  help_url: '',
};

const fields: { key: keyof GeneralSettings; label: string; type: 'text' | 'email' | 'url'; maxLength: number }[] = [
  { key: 'contact_address', label: 'বিভাগের যোগাযোগের ঠিকানা', type: 'text', maxLength: 300 },
  { key: 'office_phone', label: 'প্রকাশিত যোগাযোগ নম্বর', type: 'text', maxLength: 80 },
  { key: 'public_email', label: 'প্রকাশিত যোগাযোগ ইমেইল', type: 'email', maxLength: 254 },
  { key: 'office_hours', label: 'অফিস সময়', type: 'text', maxLength: 300 },
  { key: 'help_label', label: 'সহায়তা লিংকের নাম', type: 'text', maxLength: 80 },
  { key: 'help_url', label: 'সহায়তা লিংকের HTTPS URL', type: 'url', maxLength: 500 },
];

export const TeacherGeneralSettings: React.FC<TeacherGeneralSettingsProps> = ({ currentUser }) => {
  const [settings, setSettings] = useState<GeneralSettings>(emptySettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!supabase || currentUser.role !== 'teacher' || currentUser.status !== 'active') {
        if (mounted) {
          setMessage({ text: 'সক্রিয় শিক্ষক অ্যাকাউন্ট ছাড়া এই সেটিংস ব্যবহার করা যাবে না।', type: 'error' });
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase
        .from('site_public_info')
        .select('contact_address,office_phone,public_email,office_hours,help_label,help_url')
        .eq('id', 1)
        .maybeSingle();

      if (!mounted) return;
      if (error || !data) {
        setMessage({ text: 'সাধারণ সেটিংস লোড হয়নি: ' + (error?.message || 'রেকর্ড পাওয়া যায়নি'), type: 'error' });
      } else {
        setSettings({
          contact_address: data.contact_address ?? '',
          office_phone: data.office_phone ?? '',
          public_email: data.public_email ?? '',
          office_hours: data.office_hours ?? '',
          help_label: data.help_label ?? 'সহায়তা ডেস্ক',
          help_url: data.help_url ?? '',
        });
      }
      setLoading(false);
    };
    void load();
    return () => { mounted = false; };
  }, [currentUser.id, currentUser.role, currentUser.status]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || currentUser.role !== 'teacher' || currentUser.status !== 'active') {
      setMessage({ text: 'এই পরিবর্তনের জন্য সক্রিয় শিক্ষক অনুমতি প্রয়োজন।', type: 'error' });
      return;
    }
    if (settings.help_url.trim() && !/^https:\/\//i.test(settings.help_url.trim())) {
      setMessage({ text: 'সহায়তা লিংক অবশ্যই নিরাপদ HTTPS URL হতে হবে।', type: 'error' });
      return;
    }
    setSaving(true);
    setMessage(null);
    const updates = Object.fromEntries(fields.map(({ key }) => [key, settings[key].trim()]));
    const { data, error } = await supabase.rpc('update_teacher_general_settings', { p_updates: updates });
    setSaving(false);

    if (error || !data || typeof data !== 'object') {
      setMessage({ text: 'সাধারণ সেটিংস সংরক্ষণ হয়নি: ' + (error?.message || 'সার্ভার থেকে নিশ্চিত ফল পাওয়া যায়নি'), type: 'error' });
      return;
    }

    const saved = data as Partial<GeneralSettings>;
    const refreshed = { ...settings, ...saved };
    setSettings(refreshed);
    window.dispatchEvent(new CustomEvent('site-public-info-updated', { detail: refreshed }));
    setMessage({ text: 'সাধারণ যোগাযোগ ও অফিস তথ্য সংরক্ষিত হয়েছে।', type: 'success' });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-emerald-800" />
          <span>সাধারণ বিভাগীয় সেটিংস</span>
        </h1>
        <p className="text-xs text-stone-500 mt-1">শুধু যোগাযোগ, অফিস সময় ও সহায়তা-সংক্রান্ত প্রকাশিত তথ্য সম্পাদনা করতে পারবেন।</p>
      </header>

      {message && (
        <div className={`p-4 rounded-xl text-xs font-medium flex items-center gap-2.5 ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-6 rounded-2xl border border-stone-200 text-sm text-stone-500">সেটিংস লোড হচ্ছে...</div>
      ) : (
        <form onSubmit={save} className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {fields.map(({ key, label, type, maxLength }) => (
              <label key={key} className={`space-y-1 ${key === 'office_hours' || key === 'help_url' ? 'sm:col-span-2' : ''}`}>
                <span className="block text-xs font-semibold text-stone-700">{label}</span>
                <input
                  type={type}
                  maxLength={maxLength}
                  value={settings[key]}
                  onChange={(event) => setSettings((previous) => ({ ...previous, [key]: event.target.value }))}
                  className="w-full px-3 py-2.5 border border-stone-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </label>
            ))}
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            উপস্থিতি নীতিমালা, বিভাগের নাম, প্রতিষ্ঠানের পরিচিতি, কপিরাইট এবং অ্যাকাউন্ট/ভূমিকা ব্যবস্থাপনা এই পেজ থেকে পরিবর্তন করা যাবে না।
          </div>
          <div className="flex justify-end border-t border-stone-100 pt-4">
            <button type="submit" disabled={saving} className="py-2.5 px-5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-2">
              <Save className="w-4 h-4" />
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'সাধারণ সেটিংস সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

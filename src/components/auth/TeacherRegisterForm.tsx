import React, { useState } from 'react';
import { signUpTeacher } from '../../lib/supabase/auth';
import { AlertCircle, CheckCircle2, GraduationCap, UserPlus, X, Eye, EyeOff } from 'lucide-react';

interface TeacherRegisterFormProps {
  onClose: () => void;
  onSwitchToLogin: () => void;
}

export const TeacherRegisterForm: React.FC<TeacherRegisterFormProps> = ({
  onClose, onSwitchToLogin,
}) => {
  const [form, setForm] = useState({
    fullName: '', designation: '', academicQualification: '',
    email: '', phone: '', password: '', confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (event: React.ChangeEvent<HTMLInputElement>) => {
    setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));
    setError('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!form.fullName.trim() || !form.designation.trim() ||
        !form.academicQualification.trim() || !form.phone.trim()) {
      setError('নাম, পদবি, শিক্ষাগত যোগ্যতা ও মোবাইল নম্বর পূরণ করুন।');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      setError('সঠিক ইমেইল ঠিকানা দিন।');
      return;
    }
    if (form.password.length < 8) {
      setError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।');
      return;
    }

    setBusy(true);
    try {
      const result = await signUpTeacher(form);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setSuccess(result.message || 'শিক্ষক আবেদন জমা হয়েছে।');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'শিক্ষক আবেদন জমা দেওয়া যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = 'w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden';

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full my-2 sm:my-8 max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden border border-stone-200">
        <div className="bg-stone-900 text-white p-5 sm:p-6 relative shrink-0">
          <button type="button" onClick={onClose}
            aria-label="বন্ধ করুন" title="বন্ধ করুন" className="absolute top-3 right-3 p-2 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800 transition-colors">
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-2">
            <GraduationCap className="w-4 h-4" />
            <span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span>
          </div>
          <h2 className="text-xl font-bold font-serif-bn">শিক্ষক নিবন্ধন ও আবেদন</h2>
          <p className="text-stone-400 text-xs mt-1">শিক্ষক হিসেবে যুক্ত হওয়ার জন্য প্রয়োজনীয় তথ্য দিন</p>
        </div>

        <form onSubmit={submit} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {error && <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-800 dark:text-rose-200 flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
          {success && <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>{success}</span></div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="sm:col-span-2 block text-xs font-medium text-stone-700 space-y-1">
              শিক্ষকের পূর্ণ নাম <span className="text-rose-600">*</span>
              <input name="fullName" required value={form.fullName} onChange={change} className={fieldClass} placeholder="পূর্ণ নাম লিখুন" />
            </label>
            <label className="block text-xs font-medium text-stone-700 space-y-1">
              পদবি <span className="text-rose-600">*</span>
              <input name="designation" required value={form.designation} onChange={change} className={fieldClass} placeholder="যেমন: সহকারী অধ্যাপক" />
            </label>
            <label className="block text-xs font-medium text-stone-700 space-y-1">
              শিক্ষাগত যোগ্যতা <span className="text-rose-600">*</span>
              <input name="academicQualification" required value={form.academicQualification} onChange={change} className={fieldClass} placeholder="যেমন: এম.এ. (দর্শন)" />
            </label>
            <label className="sm:col-span-2 block text-xs font-medium text-stone-700 space-y-1">
              ইমেইল ঠিকানা (লগইন) <span className="text-rose-600">*</span>
              <input type="email" name="email" required value={form.email} onChange={change} className={fieldClass} placeholder="teacher@example.com" />
            </label>
            <label className="sm:col-span-2 block text-xs font-medium text-stone-700 space-y-1">
              মোবাইল নম্বর <span className="text-rose-600">*</span>
              <input type="tel" name="phone" required value={form.phone} onChange={change} className={fieldClass} placeholder="০১৭১১-২২৩৩৪৪" />
            </label>
            <label className="block text-xs font-medium text-stone-700 space-y-1">
              <span className="flex justify-between items-center">
                <span>পাসওয়ার্ড <span className="text-rose-600">*</span></span>
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-emerald-800 hover:bg-emerald-50" aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}>
                  {showPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                  <span>{showPassword ? 'লুকান' : 'দেখুন'}</span>
                </button>
              </span>
              <input type={showPassword ? 'text' : 'password'} name="password" required value={form.password} onChange={change} className={fieldClass} placeholder="কমপক্ষে ৮ অক্ষর" />
            </label>
            <label className="block text-xs font-medium text-stone-700 space-y-1">
              <span className="flex justify-between items-center">
                <span>পাসওয়ার্ড নিশ্চিত করুন <span className="text-rose-600">*</span></span>
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-emerald-800 hover:bg-emerald-50" aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}>
                  {showPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                  <span>{showPassword ? 'লুকান' : 'দেখুন'}</span>
                </button>
              </span>
              <input type={showPassword ? 'text' : 'password'} name="confirmPassword" required value={form.confirmPassword} onChange={change} className={fieldClass} placeholder="পুনরায় লিখুন" />
            </label>
          </div>

          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200">
            আবেদন জমা দেওয়ার পর ইমেইল যাচাই করতে হবে। বিভাগীয় প্রশাসক যাচাই করে অনুমোদন না দেওয়া পর্যন্ত শিক্ষক অ্যাকাউন্টে লগইন করা যাবে না।
          </div>

          <button type="submit" disabled={busy || !!success} className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-medium rounded-lg text-sm flex items-center justify-center gap-2">
            <UserPlus className="w-4 h-4" />{busy ? 'আবেদন জমা হচ্ছে...' : success ? 'আবেদন জমা হয়েছে' : 'শিক্ষক আবেদন জমা দিন'}
          </button>

          <div className="text-center text-xs text-stone-600 border-t border-stone-200 pt-3 space-y-2">
            <p>ইতিমধ্যে অ্যাকাউন্ট আছে? <button type="button" onClick={onSwitchToLogin} className="text-emerald-800 font-semibold hover:underline">লগইন করুন</button></p>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { signUpStudent } from '../../lib/supabase/auth';
import { UserProfile } from '../../types';
import { UserPlus, AlertCircle, CheckCircle2, X, GraduationCap, Eye, EyeOff } from 'lucide-react';

interface RegisterFormProps {
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
  onSwitchToLogin: () => void;
  onSwitchToTeacher: () => void;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({ onSuccess, onClose, onSwitchToLogin, onSwitchToTeacher }) => {
  const [formData, setFormData] = useState({
    fullName: '',
    rollNumber: '',
    regNumber: '',
    session: '২০২৩-২০২৪',
    batch: 'ব্যাচ-১৩',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    email: '',
    phone: '',
    guardianPhone: '',
    password: '',
    confirmPassword: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!formData.fullName.trim() || !formData.rollNumber.trim() || !formData.regNumber.trim()) {
      setErrorMsg('নাম, রোল নম্বর ও রেজিস্ট্রেশন নম্বর পূরণ করুন।');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setErrorMsg('সঠিক ইমেইল ঠিকানা প্রদান করুন।');
      return;
    }
    if (!formData.phone.trim() || !formData.guardianPhone.trim()) {
      setErrorMsg('শিক্ষার্থী ও অভিভাবকের মোবাইল নম্বর দিন।');
      return;
    }
    if (formData.password.length < 8) {
      setErrorMsg('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।');
      return;
    }

    setIsSubmitting(true);
    const result = await signUpStudent(formData);
    setIsSubmitting(false);

    if (!result.success) {
      setErrorMsg(result.message);
      return;
    }

    if (result.user) {
      setSuccessMsg('নিবন্ধন সম্পন্ন হয়েছে।');
      window.setTimeout(() => onSuccess(result.user!), 700);
      return;
    }

    setSuccessMsg(result.message || 'নিবন্ধন গ্রহণ করা হয়েছে। ইমেইল যাচাই সম্পন্ন হলে লগইন করুন।');
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full my-8 overflow-hidden border border-stone-200">
        {/* Header */}
        <div className="bg-stone-900 text-white p-6 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-2">
            <GraduationCap className="w-4 h-4" />
            <span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span>
          </div>
          <h2 className="text-xl font-bold font-serif-bn">শিক্ষার্থী নিবন্ধন ফরম</h2>
          <p className="text-stone-400 text-xs mt-1">
            নতুন শিক্ষার্থীদের প্রাতিষ্ঠানিক তথ্য পূরণ করে নিবন্ধন সম্পন্ন করুন
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                শিক্ষার্থীর পূর্ণ নাম (বাংলায় বা ইংরেজিতে) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="fullName"
                required
                value={formData.fullName}
                onChange={handleChange}
                placeholder="যেমন: মো. কামরুল হাসান"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Roll Number */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                শ্রেণি রোল নম্বর <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="rollNumber"
                required
                value={formData.rollNumber}
                onChange={handleChange}
                placeholder="যেমন: ১০১"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Registration Number */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                রেজিস্ট্রেশন নম্বর <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="regNumber"
                required
                value={formData.regNumber}
                onChange={handleChange}
                placeholder="যেমন: ২০২২৩৪০১"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Academic Session */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                শিক্ষাবর্ষ <span className="text-rose-600">*</span>
              </label>
              <select
                name="session"
                value={formData.session}
                onChange={handleChange}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden bg-white"
              >
                <option value="২০২১-২০২২">২০২১-২০২২</option>
                <option value="২০২২-২০২৩">২০২২-২০২৩</option>
                <option value="২০২৩-২০২৪">২০২৩-২০২৪</option>
                <option value="২০২৪-২০২৫">২০২৪-২০২৫</option>
                <option value="২০২৫-২০২৬">২০২৫-২০২৬</option>
              </select>
            </div>

            {/* Batch */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                ব্যাচ <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="batch"
                required
                value={formData.batch}
                onChange={handleChange}
                placeholder="যেমন: ব্যাচ-১২"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Semester / Year */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                বর্ষ ও সেমিস্টার <span className="text-rose-600">*</span>
              </label>
              <select
                name="semester"
                value={formData.semester}
                onChange={handleChange}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden bg-white"
              >
                <option value="১ম বর্ষ / ১ম সেমিস্টার">১ম বর্ষ / ১ম সেমিস্টার</option>
                <option value="১ম বর্ষ / ২য় সেমিস্টার">১ম বর্ষ / ২য় সেমিস্টার</option>
                <option value="২য় বর্ষ / ৩য় সেমিস্টার">২য় বর্ষ / ৩য় সেমিস্টার</option>
                <option value="২য় বর্ষ / ৪র্থ সেমিস্টার">২য় বর্ষ / ৪র্থ সেমিস্টার</option>
                <option value="৩য় বর্ষ / ৫ম সেমিস্টার">৩য় বর্ষ / ৫ম সেমিস্টার</option>
                <option value="৩য় বর্ষ / ৬ষ্ঠ সেমিস্টার">৩য় বর্ষ / ৬ষ্ঠ সেমিস্টার</option>
                <option value="৪র্থ বর্ষ / ৭ম সেমিস্টার">৪র্থ বর্ষ / ৭ম সেমিস্টার</option>
                <option value="৪র্থ বর্ষ / ৮ম সেমিস্টার">৪র্থ বর্ষ / ৮ম সেমিস্টার</option>
              </select>
            </div>

            {/* Email */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                ইমেইল ঠিকানা (ভবিষ্যতে লগইন করার জন্য) <span className="text-rose-600">*</span>
              </label>
              <input
                type="email"
                name="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="student@example.com"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Student Phone */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                শিক্ষার্থীর মোবাইল নম্বর <span className="text-rose-600">*</span>
              </label>
              <input
                type="tel"
                name="phone"
                required
                value={formData.phone}
                onChange={handleChange}
                placeholder="০১৭১১-২২৩৩৪৪"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Guardian Phone */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                অভিভাবকের মোবাইল নম্বর <span className="text-rose-600">*</span>
              </label>
              <input
                type="tel"
                name="guardianPhone"
                required
                value={formData.guardianPhone}
                onChange={handleChange}
                placeholder="০১৮১১-২২৩৩৪৪"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-medium text-stone-700">
                  পাসওয়ার্ড <span className="text-rose-600">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[11px] text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'লুকান' : 'দেখুন'}</span>
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                value={formData.password}
                onChange={handleChange}
                placeholder="কমপক্ষে ৮ অক্ষর"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                পাসওয়ার্ড নিশ্চিত করুন <span className="text-rose-600">*</span>
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                name="confirmPassword"
                required
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-medium rounded-lg text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isSubmitting ? 'নিবন্ধন করা হচ্ছে...' : 'নিবন্ধন সম্পন্ন করুন'}</span>
            </button>
          </div>

          <div className="text-center text-xs text-stone-600 border-t border-stone-200 pt-3 space-y-2">
            <p>আপনি কি শিক্ষক? <button type="button" onClick={onSwitchToTeacher} className="text-emerald-800 font-semibold hover:underline">শিক্ষক নিবন্ধন ফরমে যান</button></p>
            <p>ইতিমধ্যে অ্যাকাউন্ট আছে?{' '}
              <button type="button" onClick={onSwitchToLogin} className="text-emerald-800 font-semibold hover:underline">এখানে লগইন করুন</button>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};

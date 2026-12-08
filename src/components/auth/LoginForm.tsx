import React, { useState } from 'react';
import { dbStore } from '../../lib/db/store';
import { UserProfile } from '../../types';
import { LogIn, Key, Mail, AlertCircle, ShieldCheck, GraduationCap, X, Eye, EyeOff } from 'lucide-react';

interface LoginFormProps {
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
  onSwitchToRegister: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onSuccess, onClose, onSwitchToRegister }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotNotice, setShowForgotNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim()) {
      setErrorMsg('দয়া করে আপনার ইমেইল ঠিকানা প্রদান করুন।');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      const res = dbStore.login(email, password);
      setIsLoading(false);
      if (res.success && res.user) {
        onSuccess(res.user);
      } else {
        setErrorMsg(res.message || 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।');
      }
    }, 400);
  };

  // Demo accounts helper
  const handleQuickLogin = (role: 'admin' | 'student') => {
    if (role === 'admin') {
      setEmail('head.philosophy@mgc.ac.bd');
      setPassword('admin123');
    } else {
      setEmail('noman.student@mgc.ac.bd');
      setPassword('student123');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-stone-900 text-white p-6 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 text-emerald-400 text-xs font-semibold mb-2">
            <GraduationCap className="w-4 h-4" />
            <span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span>
          </div>
          <h2 className="text-xl font-bold font-serif-bn">পোর্টালে লগইন করুন</h2>
          <p className="text-stone-400 text-xs mt-1">
            শিক্ষার্থী ও শিক্ষকমণ্ডলীর জন্য সমন্বিত পোর্টাল
          </p>
        </div>

        {/* Quick Demo Selector */}
        <div className="p-4 bg-stone-50 border-b border-stone-200">
          <p className="text-xs font-medium text-stone-600 mb-2">
            দ্রুত যাচাইয়ের জন্য ডেমো অ্যাকাউন্ট নির্বাচন করুন:
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleQuickLogin('admin')}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>বিভাগীয় প্রধান (অ্যাডমিন)</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin('student')}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>শিক্ষার্থী</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              ইমেইল ঠিকানা <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@mgc.ac.bd"
                className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-medium text-stone-700">
                পাসওয়ার্ড <span className="text-rose-600">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowForgotNotice(!showForgotNotice)}
                className="text-xs text-emerald-800 hover:underline cursor-pointer"
              >
                পাসওয়ার্ড ভুলে গেছেন?
              </button>
            </div>
            {showForgotNotice && (
              <div className="mb-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed animate-in fade-in duration-150">
                পাসওয়ার্ড পুনরুদ্ধারের জন্য বিভাগীয় কার্যালয়ে অথবা প্রধান শিক্ষকের সাথে সরাসরি যোগাযোগ করুন।
              </div>
            )}
            <div className="relative">
              <Key className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-10 py-2 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 p-0.5 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                title={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড প্রদর্শন করুন'}
                aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড প্রদর্শন করুন'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4 text-stone-600" />
                ) : (
                  <Eye className="w-4 h-4 text-stone-500" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-medium rounded-lg text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? 'প্রবেশ করা হচ্ছে...' : 'লগইন করুন'}</span>
          </button>

          <div className="pt-3 text-center text-xs text-stone-600 border-t border-stone-200">
            নতুন শিক্ষার্থী?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="text-emerald-800 font-semibold hover:underline"
            >
              এখানে নিবন্ধন করুন
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

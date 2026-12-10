import React, { useState } from 'react';
import { signInWithPassword } from '../../lib/supabase/auth';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { LogIn, Key, Mail, AlertCircle, GraduationCap, X, Eye, EyeOff } from 'lucide-react';

interface LoginFormProps {
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
  onSwitchToRegister: () => void;
  onSwitchToTeacher: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onSuccess, onClose, onSwitchToRegister, onSwitchToTeacher }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotNotice, setShowForgotNotice] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [isResetLoading, setIsResetLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setForgotMsg('');
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('পাসওয়ার্ড রিসেটের জন্য আগে নিবন্ধিত ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!supabase) {
      setErrorMsg('সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।');
      return;
    }
    setIsResetLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    setIsResetLoading(false);
    if (error) setErrorMsg(error.message);
    else setForgotMsg('পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। আপনার ইমেইল ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('ইমেইল ও পাসওয়ার্ড প্রদান করুন।');
      return;
    }

    setIsLoading(true);
    try {
      const result = await signInWithPassword(email, password);
      if (result.success && result.user) {
        onSuccess(result.user);
      } else if (!result.success) {
        setErrorMsg(result.message);
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'লগইন করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-stone-900 text-white p-5 sm:p-6 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন" title="বন্ধ করুন" className="absolute top-3 right-3 p-2 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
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
                onClick={() => { setShowForgotNotice(true); void handleForgotPassword(); }}
                disabled={isResetLoading}
                className="text-xs text-emerald-800 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {isResetLoading ? 'লিংক পাঠানো হচ্ছে...' : 'পাসওয়ার্ড ভুলে গেছেন?'}
              </button>
            </div>
            {showForgotNotice && (
              <div className={`mb-2 p-2.5 rounded-lg text-xs leading-relaxed animate-in fade-in duration-150 ${forgotMsg ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-amber-50 border border-amber-200 text-amber-900'}`}>
                {forgotMsg || 'আপনার ইমেইল ঠিকানায় রিসেট লিংক পাঠানোর অনুরোধ করা হচ্ছে।'}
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

          <div className="pt-3 border-t border-stone-200 space-y-3">
            <p className="text-center text-xs text-stone-500">নতুন অ্যাকাউন্ট নিবন্ধন</p>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={onSwitchToRegister}
                className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2.5 text-xs font-semibold text-stone-700 hover:border-emerald-700 hover:text-emerald-800 transition-colors">
                শিক্ষার্থী নিবন্ধন
              </button>
              <button type="button" onClick={onSwitchToTeacher}
                className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2.5 text-xs font-semibold text-stone-700 hover:border-emerald-700 hover:text-emerald-800 transition-colors">
                শিক্ষক নিবন্ধন
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

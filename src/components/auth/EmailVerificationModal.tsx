import React, { useState } from 'react';
import { UserProfile } from '../../types';
import { supabase } from '../../lib/supabase/client';
import { ShieldCheck, Mail, Phone, AlertCircle, CheckCircle2, X, RotateCw, GraduationCap } from 'lucide-react';

interface EmailVerificationModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onVerified: (user: UserProfile) => void;
}

export const EmailVerificationModal: React.FC<EmailVerificationModalProps> = ({ currentUser, onClose, onVerified }) => {
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSending, setIsSending] = useState(false);
  const emailVerified = Boolean(currentUser.email_verified);
  const phoneVerified = Boolean(currentUser.phone_verified);

  const handleResendEmail = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!supabase) {
      setErrorMsg('সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।');
      return;
    }
    if (emailVerified) {
      setSuccessMsg('আপনার ইমেইল ইতোমধ্যে যাচাই করা হয়েছে।');
      return;
    }
    setIsSending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: currentUser.email,
      options: { emailRedirectTo: 'https://moulvibazar-philosophy-portal.pages.dev/' },
    });
    setIsSending(false);
    if (error) {
      setErrorMsg(error.message.includes('rate limit') || error.message.includes('rate_limit')
        ? 'ইমেইল পাঠানোর সীমা অতিক্রম হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
        : 'যাচাই ইমেইল পাঠানো যায়নি: ' + error.message);
      return;
    }
    setSuccessMsg('যাচাই লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন। লিংকে ক্লিক করার পর আবার লগইন করুন।');
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full my-2 max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden border border-stone-200">
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-6 relative">
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="absolute top-3 right-3 p-2 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800" title="বন্ধ করুন"><X className="w-5 h-5" /></button>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1.5"><GraduationCap className="w-4 h-4" /><span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span></div>
          <h2 className="text-lg sm:text-xl font-bold font-serif-bn">ইমেইল ও মোবাইল যাচাই</h2>
          <p className="text-emerald-200 text-xs mt-1">প্রকৃত অ্যাকাউন্ট যাচাইয়ের অবস্থা</p>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {errorMsg && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{errorMsg}</span></div>}
          {successMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /><span>{successMsg}</span></div>}
          <div className="rounded-xl border border-stone-200 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2"><Mail className="w-4 h-4 text-stone-500 shrink-0" /><div className="min-w-0"><p className="text-xs font-semibold text-stone-800">ইমেইল</p><p className="text-xs text-stone-500 break-all">{currentUser.email}</p></div></div>
              <span className={emailVerified ? 'text-xs font-semibold text-emerald-700' : 'text-xs font-semibold text-amber-700'}>{emailVerified ? 'যাচাইকৃত ✓' : 'যাচাই বাকি'}</span>
            </div>
            {!emailVerified && <button type="button" onClick={handleResendEmail} disabled={isSending} className="w-full py-2 px-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"><RotateCw className={`w-3.5 h-3.5 ${isSending ? 'animate-spin' : ''}`} />{isSending ? 'ইমেইল পাঠানো হচ্ছে...' : 'যাচাই ইমেইল পুনরায় পাঠান'}</button>}
          </div>
          <div className="rounded-xl border border-stone-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2"><Phone className="w-4 h-4 text-stone-500 shrink-0" /><div><p className="text-xs font-semibold text-stone-800">মোবাইল নম্বর</p><p className="text-xs text-stone-500">{currentUser.phone || 'নম্বর যুক্ত করা নেই'}</p></div></div>
              <span className={phoneVerified ? 'text-xs font-semibold text-emerald-700' : 'text-xs font-semibold text-amber-700'}>{phoneVerified ? 'যাচাইকৃত ✓' : 'যাচাই বাকি'}</span>
            </div>
            {!phoneVerified && <p className="text-xs text-stone-600 leading-relaxed">মোবাইলে আসল OTP পাঠানোর জন্য SMS Provider সংযুক্ত করা প্রয়োজন। বর্তমানে SMS সেবা সেটআপ না থাকায় এখানে কোনো ডেমো কোড দেখানো বা ভুয়া যাচাইকরণ করা হচ্ছে না।</p>}
          </div>
          <p className="text-[11px] text-stone-500">ইমেইল লিংকে ক্লিক করার পর লগআউট করে পুনরায় লগইন করলে যাচাইয়ের অবস্থা হালনাগাদ হবে।</p>
          <button type="button" onClick={onClose} className="w-full py-2.5 px-4 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-sm font-medium">বন্ধ করুন</button>
        </div>
      </div>
    </div>
  );
};

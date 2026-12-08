import React, { useState, useEffect } from 'react';
import { dbStore } from '../../lib/db/store';
import { UserProfile } from '../../types';
import { 
  ShieldCheck, 
  Mail, 
  Phone, 
  AlertCircle, 
  CheckCircle2, 
  X, 
  RotateCw, 
  KeyRound,
  GraduationCap
} from 'lucide-react';

interface EmailVerificationModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onVerified: (user: UserProfile) => void;
}

export const EmailVerificationModal: React.FC<EmailVerificationModalProps> = ({
  currentUser,
  onClose,
  onVerified,
}) => {
  const [code, setCode] = useState(currentUser.verification_code || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setInfoMsg('');

    if (!code.trim()) {
      setErrorMsg('অনুগ্রহ করে ৬-সংখ্যার ভেরিফিকেশন কোডটি প্রদান করুন।');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const res = dbStore.verifyEmailOrPhone(currentUser.id, code);
      setIsSubmitting(false);

      if (res.success && res.user) {
        setSuccessMsg(res.message);
        setTimeout(() => {
          onVerified(res.user!);
          onClose();
        }, 1200);
      } else {
        setErrorMsg(res.message);
      }
    }, 400);
  };

  const handleResendCode = () => {
    setIsResending(true);
    setErrorMsg('');
    setSuccessMsg('');

    setTimeout(() => {
      const res = dbStore.sendVerificationCode(currentUser.id);
      setIsResending(false);
      if (res.success) {
        if (res.code) {
          setCode(res.code);
        }
        setInfoMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-6 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors cursor-pointer"
            title="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1.5">
            <GraduationCap className="w-4 h-4" />
            <span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold font-serif-bn">ইমেইল ও মোবাইল ভেরিফিকেশন</h2>
          <p className="text-emerald-200 text-xs mt-1">
            অ্যাকাউন্টের সত্যতা ও নিরাপত্তা নিশ্চিতে কোড দিয়ে যাচাই করুন
          </p>
        </div>

        {/* Verification Status & Info Card */}
        <div className="p-4 bg-stone-50 border-b border-stone-200 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-stone-500 font-medium">ব্যবহারকারী:</span>
            <span className="font-bold text-stone-900">{currentUser.full_name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500 font-medium flex items-center gap-1">
              <Mail className="w-3.5 h-3.5 text-stone-400" /> ইমেইল:
            </span>
            <span className="font-semibold text-stone-800">{currentUser.email}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500 font-medium flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-stone-400" /> মোবাইল:
            </span>
            <span className="font-semibold text-stone-800">{currentUser.phone || 'যুক্ত করা নেই'}</span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleVerify} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-start gap-2 animate-in fade-in">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* OTP Code Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-stone-700">
                ৬-সংখ্যার ওটিপি (OTP) ভেরিফিকেশন কোড:
              </label>
              <button
                type="button"
                onClick={handleResendCode}
                disabled={isResending}
                className="text-xs text-emerald-800 hover:underline flex items-center gap-1 font-medium cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3 h-3 ${isResending ? 'animate-spin' : ''}`} />
                <span>{isResending ? 'কোড পাঠানো হচ্ছে...' : 'পুনরায় কোড পাঠান'}</span>
              </button>
            </div>

            <div className="relative">
              <KeyRound className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="যেমন: ১২৩৪৫৬"
                className="w-full pl-9 pr-4 py-2.5 text-center text-lg tracking-widest font-mono font-bold border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
            </div>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              ডেমো সুবিধার্থে আপনার সিস্টেমে তৈরি ভেরিফিকেশন কোড: <code className="px-1.5 py-0.5 bg-stone-100 rounded text-emerald-800 font-bold">{currentUser.verification_code || '123456'}</code> (বা মাস্টার কোড <code className="px-1.5 py-0.5 bg-stone-100 rounded text-stone-700 font-bold">123456</code> ব্যবহার করতে পারেন)।
            </p>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-medium rounded-lg text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isSubmitting ? 'যাচাই করা হচ্ছে...' : 'ভেরিফাই সম্পন্ন করুন'}</span>
            </button>
          </div>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-stone-500 hover:text-stone-700"
            >
              পরে ভেরিফাই করব
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

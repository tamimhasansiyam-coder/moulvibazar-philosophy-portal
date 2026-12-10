import React, { useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { Lock, KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2, X, Mail } from 'lucide-react';

interface ChangePasswordModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onSuccess?: () => void;
  isRecovery?: boolean;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ currentUser, onClose, onSuccess, isRecovery = false }) => {
  const [mode, setMode] = useState<'change' | 'forgot' | 'recovery'>(isRecovery ? 'recovery' : 'change');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!supabase) {
      setMessage({ text: 'সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।', success: false });
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(currentUser.email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setMessage({ text: 'পাসওয়ার্ড রিসেটের লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।', success: true });
      } else {
        if (newPassword.length < 8) throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
        if (newPassword !== confirmPassword) throw new Error('নতুন পাসওয়ার্ড দুটি মিলছে না।');
        if (mode === 'change') {
          if (!currentPassword) throw new Error('বর্তমান পাসওয়ার্ড লিখুন।');
          const { error: verifyError } = await supabase.auth.signInWithPassword({ email: currentUser.email, password: currentPassword });
          if (verifyError) throw new Error('বর্তমান পাসওয়ার্ড সঠিক নয়।');
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setMessage({ text: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।', success: true });
        onSuccess?.();
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।', success: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full my-2 max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden border border-stone-200">
        <div className="bg-stone-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 rounded-lg bg-emerald-800 text-emerald-200 flex items-center justify-center"><Lock className="w-5 h-5" /></div><div><h2 className="font-bold text-lg">পাসওয়ার্ড ও অ্যাকাউন্ট নিরাপত্তা</h2><p className="text-xs text-stone-400">{currentUser.email}</p></div></div>
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" title="বন্ধ করুন" className="p-2 text-stone-300 hover:text-white rounded-lg"><X className="w-5 h-5" /></button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {!isRecovery && <div className="flex gap-2 mb-5">
            <button type="button" onClick={() => { setMode('change'); setMessage(null); }} className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${mode === 'change' ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white text-stone-600 border-stone-300'}`}>পাসওয়ার্ড পরিবর্তন</button>
            <button type="button" onClick={() => { setMode('forgot'); setMessage(null); }} className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${mode === 'forgot' ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-white text-stone-600 border-stone-300'}`}>পাসওয়ার্ড ভুলে গেছেন?</button>
          </div>}
          {message && <div className={`mb-4 p-3 rounded-lg flex items-start gap-2 text-xs ${message.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>{message.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}<span>{message.text}</span></div>}
          <form onSubmit={submit} className="space-y-4">
            {mode === 'forgot' ? <div className="text-sm text-stone-600"><Mail className="w-5 h-5 text-emerald-800 mb-2" /><p>আপনার নিবন্ধিত ইমেইল ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।</p><p className="font-semibold mt-2">{currentUser.email}</p></div> : <>
              {mode === 'change' && <div><label className="block text-xs font-semibold text-stone-700 mb-1">বর্তমান পাসওয়ার্ড *</label><input type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /></div>}
              <div><label className="block text-xs font-semibold text-stone-700 mb-1">নতুন পাসওয়ার্ড *</label><div className="relative"><input type={showPassword ? 'text' : 'password'} required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="কমপক্ষে ৮ অক্ষর" className="w-full px-3 py-2.5 pr-10 border border-stone-300 rounded-lg bg-white" /><button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-2.5 text-stone-500">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div></div>
              <div><label className="block text-xs font-semibold text-stone-700 mb-1">নতুন পাসওয়ার্ড নিশ্চিত করুন *</label><input type="password" required minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /></div>
            </>}
            <div className="flex justify-end gap-2 pt-3 border-t border-stone-200"><button type="button" onClick={onClose} className="px-4 py-2 text-xs border border-stone-300 rounded-lg">বন্ধ করুন</button><button type="submit" disabled={busy} className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 rounded-lg flex items-center gap-2">{mode === 'forgot' ? <Mail className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}{busy ? 'অপেক্ষা করুন...' : mode === 'forgot' ? 'রিসেট লিংক পাঠান' : 'পাসওয়ার্ড সংরক্ষণ করুন'}</button></div>
          </form>
        </div>
      </div>
    </div>
  );
};

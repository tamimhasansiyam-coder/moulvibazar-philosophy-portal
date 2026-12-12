import React, { useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { User, X, Save, CheckCircle2, AlertCircle } from 'lucide-react';

interface ProfileEditModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({ currentUser, onClose, onUpdated }) => {
  const [fullName, setFullName] = useState(currentUser.full_name || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [address, setAddress] = useState(currentUser.address || '');
  const [guardianPhone, setGuardianPhone] = useState(currentUser.guardian_phone || '');
  const [email, setEmail] = useState(currentUser.email || '');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isStudent = currentUser.role === 'student';
  const roleLabel: Record<string, string> = {
    student: 'শিক্ষার্থী প্রোফাইল',
    teacher: 'শিক্ষক প্রোফাইল',
    admin: 'অ্যাডমিন প্রোফাইল',
    department_admin: 'বিভাগীয় অ্যাডমিন প্রোফাইল',
    super_admin: 'সুপার অ্যাডমিন প্রোফাইল',
    developer: 'ডেভেলপার প্রোফাইল',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!supabase) {
      setMsg({ text: 'সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।', type: 'error' });
      return;
    }
    if (!fullName.trim()) {
      setMsg({ text: 'পূর্ণ নাম আবশ্যক।', type: 'error' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMsg({ text: 'সঠিক ইমেইল ঠিকানা লিখুন।', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      const emailChanged = email.trim().toLowerCase() !== currentUser.email.toLowerCase();
      if (emailChanged) {
        const { error: emailError } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() });
        if (emailError) throw emailError;
      }

      const updates = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        guardian_phone: isStudent ? (guardianPhone.trim() || null) : currentUser.guardian_phone || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('profiles').update(updates).eq('id', currentUser.id);
      if (error) throw error;

      const updatedUser: UserProfile = {
        ...currentUser,
        full_name: updates.full_name,
        phone: updates.phone || undefined,
        address: updates.address || undefined,
        guardian_phone: updates.guardian_phone || undefined,
      };
      onUpdated(updatedUser);
      setMsg({
        text: emailChanged
          ? 'প্রোফাইল সংরক্ষিত হয়েছে। নতুন ইমেইলে পাঠানো যাচাইকরণ লিংকে ক্লিক করলে লগইন ইমেইল পরিবর্তন সম্পন্ন হবে।'
          : 'আপনার প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।',
        type: 'success',
      });
      if (!emailChanged) window.setTimeout(onClose, 1100);
    } catch (error) {
      setMsg({ text: error instanceof Error ? error.message : 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full my-2 sm:my-6 max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden border border-stone-200">
        <div className="bg-stone-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-800 text-emerald-200 flex items-center justify-center"><User className="w-5 h-5" /></div>
            <div><h3 className="font-bold text-base">প্রোফাইল এডিট</h3><p className="text-[11px] text-stone-400">{roleLabel[currentUser.role] || 'ব্যবহারকারী প্রোফাইল'}</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" title="বন্ধ করুন" className="p-2 text-stone-300 hover:text-white rounded-lg"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-3.5 text-sm">
          {msg && <div className={`p-3 rounded-lg flex items-start gap-2 text-xs ${msg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
            {msg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}<span>{msg.text}</span>
          </div>}
          <div><label className="block text-xs font-semibold text-stone-700 mb-1">পূর্ণ নাম *</label><input required value={fullName} onChange={e => setFullName(e.target.value)} className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /></div>
          <div><label className="block text-xs font-semibold text-stone-700 mb-1">ইমেইল ঠিকানা *</label><input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /><p className="text-[11px] text-stone-500 mt-1">ইমেইল পরিবর্তন করলে নতুন ঠিকানায় যাচাইকরণ লিংক যাবে।</p></div>
          <div><label className="block text-xs font-semibold text-stone-700 mb-1">মোবাইল নম্বর</label><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="০১৭১১-২২৩৩৪৪" className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /></div>
          <div><label className="block text-xs font-semibold text-stone-700 mb-1">বর্তমান ঠিকানা</label><textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} placeholder="আপনার বর্তমান ঠিকানা" className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white resize-y" /></div>
          {isStudent && <div><label className="block text-xs font-semibold text-stone-700 mb-1">অভিভাবকের মোবাইল নম্বর</label><input value={guardianPhone} onChange={e => setGuardianPhone(e.target.value)} className="w-full px-3 py-2.5 border border-stone-300 rounded-lg bg-white" /></div>}
          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200"><button type="button" onClick={onClose} className="px-4 py-2 border border-stone-300 rounded-lg text-stone-700">বাতিল</button><button type="submit" disabled={isSubmitting} className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg font-semibold flex items-center gap-2"><Save className="w-4 h-4" />{isSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ'}</button></div>
        </form>
      </div>
    </div>
  );
};

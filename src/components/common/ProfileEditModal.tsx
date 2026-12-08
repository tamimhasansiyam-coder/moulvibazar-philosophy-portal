import React, { useState } from 'react';
import { dbStore } from '../../lib/db/store';
import { UserProfile } from '../../types';
import { toBengaliNumber } from '../../lib/utils/bengali';
import { User, X, Save, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';

interface ProfileEditModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  currentUser,
  onClose,
  onUpdated,
}) => {
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [guardianPhone, setGuardianPhone] = useState(currentUser.guardian_phone || '');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setMsg({ text: 'নামের ঘর খালি রাখা যাবে না।', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const res = dbStore.updateProfile(currentUser.id, {
        full_name: fullName.trim(),
        phone: phone.trim(),
        guardian_phone: guardianPhone.trim(),
      });

      setIsSubmitting(false);
      if (res.success && res.user) {
        setMsg({ text: 'আপনার নাম ও তথ্য সফলভাবে পরিবর্তন করা হয়েছে!', type: 'success' });
        onUpdated(res.user);
        setTimeout(() => {
          onClose();
        }, 800);
      } else {
        setMsg({ text: res.message || 'সংরক্ষণে সমস্যা হয়েছে।', type: 'error' });
      }
    }, 300);
  };

  const isTeacher = ['admin', 'department_admin', 'super_admin'].includes(currentUser.role);

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-stone-900 text-white p-5 flex items-center justify-between border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-800 text-emerald-200 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif-bn">
                {isTeacher ? 'শিক্ষকের নাম ও তথ্য পরিবর্তন' : 'শিক্ষার্থীর নাম ও তথ্য পরিবর্তন'}
              </h3>
              <p className="text-[11px] text-stone-400">
                {isTeacher ? 'বিভাগীয় প্রধান / শিক্ষক প্রোফাইল' : `রোল: ${toBengaliNumber(currentUser.roll_number)} · দর্শন বিভাগ`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {msg && (
            <div
              className={`p-3 rounded-lg flex items-center gap-2 font-medium ${
                msg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {msg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{msg.text}</span>
            </div>
          )}

          {/* Full Name Input */}
          <div>
            <label className="block font-bold text-stone-800 mb-1.5 text-xs">
              পূর্ণ নাম (পরিবর্তন করতে এখানে নতুন নাম লিখুন) <span className="text-rose-600">*</span>:
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="আপনার পূর্ণ নাম..."
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-hidden bg-white"
            />
            <p className="text-[11px] text-stone-500 mt-1">
              {isTeacher
                ? 'এই নামটি বিভাগীয় প্রধান হিসেবে সকল নোটিশ ও হাজিরা নথিতে প্রদর্শিত হবে।'
                : 'এই নামটি হাজিরা তালিকা, রিপোর্ট ও অ্যাকাডেমিক রেকর্ডে সংরক্ষিত হবে।'}
            </p>
          </div>

          {/* Contact Fields */}
          <div>
            <label className="block font-medium text-stone-700 mb-1">
              মোবাইল নম্বর:
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="০১৭১১-২২৩৩৪৪"
              className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
          </div>

          {!isTeacher && (
            <div>
              <label className="block font-medium text-stone-700 mb-1">
                অভিভাবকের মোবাইল নম্বর (SMS ও WhatsApp এর জন্য):
              </label>
              <input
                type="text"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="০১৮১১-২২৩৩৪৪"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 rounded-lg bg-white hover:bg-stone-100 text-stone-700 font-medium cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'নাম পরিবর্তন সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

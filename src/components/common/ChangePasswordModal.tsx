import React, { useState, useEffect } from 'react';
import { dbStore } from '../../lib/db/store';
import { UserProfile } from '../../types';
import { Lock, KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2, X, ShieldCheck } from 'lucide-react';

interface ChangePasswordModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  currentUser,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!currentPassword.trim()) {
      setErrorMsg('আপনার বর্তমান পাসওয়ার্ডটি লিখুন।');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।');
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMsg('নতুন পাসওয়ার্ডটি বর্তমান পাসওয়ার্ডের চেয়ে ভিন্ন হতে হবে।');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const res = dbStore.changePassword(currentUser.id, currentPassword, newPassword);
      setIsSubmitting(false);

      if (res.success) {
        setSuccessMsg(res.message);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          if (onSuccess) onSuccess();
          onClose();
        }, 1500);
      } else {
        setErrorMsg(res.message);
      }
    }, 400);
  };

  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser.role);

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-stone-900 via-stone-850 to-stone-900 text-white p-5 relative border-b border-stone-800">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors cursor-pointer"
            title="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1.5">
            {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>{isAdmin ? 'শিক্ষক / প্রশাসন নিরাপত্তা' : 'শিক্ষার্থী অ্যাকাউন্ট নিরাপত্তা'}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold font-serif-bn">পাসওয়ার্ড পরিবর্তন করুন</h2>
          <p className="text-stone-400 text-xs mt-1">
            {currentUser.full_name} ({currentUser.email})
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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

          {/* Current Password */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-stone-700">
                বর্তমান পাসওয়ার্ড <span className="text-rose-600">*</span>
              </label>
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type={showCurrentPassword ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="আপনার বর্তমান পাসওয়ার্ড লিখুন"
                className="w-full pl-9 pr-10 py-2 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                className="absolute right-3 top-2.5 p-0.5 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                title={showCurrentPassword ? 'লুকান' : 'প্রদর্শন করুন'}
              >
                {showCurrentPassword ? <EyeOff className="w-4 h-4 text-stone-600" /> : <Eye className="w-4 h-4 text-stone-500" />}
              </button>
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              {isAdmin ? 'ডেমো শিক্ষক পাসওয়ার্ড: admin123' : 'ডেমো শিক্ষার্থী পাসওয়ার্ড: student123'}
            </p>
          </div>

          {/* New Password */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              নতুন পাসওয়ার্ড <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type={showNewPassword ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড"
                className="w-full pl-9 pr-10 py-2 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-2.5 p-0.5 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                title={showNewPassword ? 'লুকান' : 'প্রদর্শন করুন'}
              >
                {showNewPassword ? <EyeOff className="w-4 h-4 text-stone-600" /> : <Eye className="w-4 h-4 text-stone-500" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-stone-500">
              <span className={newPassword.length >= 6 ? 'text-emerald-700 font-semibold' : 'text-stone-500'}>
                • কমপক্ষে ৬ অক্ষর হতে হবে {newPassword.length >= 6 && '✓'}
              </span>
            </div>
          </div>

          {/* Confirm New Password */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              নতুন পাসওয়ার্ড পুনরায় লিখুন <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড নিশ্চিত করুন"
                className="w-full pl-9 pr-10 py-2 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-2.5 p-0.5 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                title={showConfirmPassword ? 'লুকান' : 'প্রদর্শন করুন'}
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4 text-stone-600" /> : <Eye className="w-4 h-4 text-stone-500" />}
              </button>
            </div>
            {confirmPassword && (
              <div className="text-[11px] mt-1">
                {newPassword === confirmPassword ? (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> পাসওয়ার্ড মিলেছে
                  </span>
                ) : (
                  <span className="text-rose-600">পাসওয়ার্ড মিলছে না</span>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'সংরক্ষণ করা হচ্ছে...' : 'পাসওয়ার্ড আপডেট করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

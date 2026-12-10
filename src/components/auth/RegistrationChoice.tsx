import React from 'react';
import { GraduationCap, UserRound, X, ChevronRight } from 'lucide-react';

interface RegistrationChoiceProps {
  onClose: () => void;
  onStudent: () => void;
  onTeacher: () => void;
}

export const RegistrationChoice: React.FC<RegistrationChoiceProps> = ({ onClose, onStudent, onTeacher }) => (
  <div className="fixed inset-0 z-[60] bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
    <div role="dialog" aria-modal="true" aria-labelledby="registration-choice-title" className="relative my-auto w-full max-w-md rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
      <div className="bg-stone-900 text-white p-5 sm:p-6">
        <button type="button" onClick={onClose} aria-label="বন্ধ করুন" title="বন্ধ করুন" className="absolute top-3 right-3 p-2 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800">
          <X className="w-5 h-5" />
        </button>
        <p className="text-xs font-semibold text-emerald-400 mb-2">দর্শন বিভাগ · মৌলভীবাজার সরকারি কলেজ</p>
        <h2 id="registration-choice-title" className="text-xl font-bold font-serif-bn">নিবন্ধনের ধরন নির্বাচন করুন</h2>
        <p className="mt-1 text-xs text-stone-400">আপনি শিক্ষার্থী নাকি শিক্ষক—সেই অনুযায়ী নিবন্ধন করুন।</p>
      </div>
      <div className="p-4 sm:p-5 space-y-3">
        <button type="button" onClick={onStudent} className="w-full flex items-center gap-3 p-4 rounded-xl border border-stone-200 hover:border-emerald-600 hover:bg-emerald-50/60 text-left transition-colors">
          <span className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center"><GraduationCap className="w-6 h-6" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold text-stone-900">শিক্ষার্থী নিবন্ধন</span><span className="block text-xs text-stone-500 mt-0.5">শিক্ষার্থীদের জন্য নতুন অ্যাকাউন্ট তৈরি</span></span>
          <ChevronRight className="w-5 h-5 text-stone-400" />
        </button>
        <button type="button" onClick={onTeacher} className="w-full flex items-center gap-3 p-4 rounded-xl border border-stone-200 hover:border-emerald-600 hover:bg-emerald-50/60 text-left transition-colors">
          <span className="w-11 h-11 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center"><UserRound className="w-6 h-6" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold text-stone-900">শিক্ষক নিবন্ধন</span><span className="block text-xs text-stone-500 mt-0.5">শিক্ষকদের জন্য নিবন্ধনের আবেদন</span></span>
          <ChevronRight className="w-5 h-5 text-stone-400" />
        </button>
      </div>
    </div>
  </div>
);

import React from 'react';
import type { UserProfile } from '../../types';
import { ShieldCheck, Users, GraduationCap, Settings, KeyRound, Eye } from 'lucide-react';

interface DeveloperDashboardProps {
  currentUser: UserProfile;
  onNavigate: (view: string) => void;
  onPreviewStudent: () => void;
  onPreviewTeacher: () => void;
}

export const DeveloperDashboard: React.FC<DeveloperDashboardProps> = ({ currentUser, onNavigate, onPreviewStudent, onPreviewTeacher }) => (
  <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-emerald-950 to-slate-900 text-white p-6 sm:p-8 shadow-lg">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6 text-emerald-200" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-emerald-200">ব্যক্তিগত ডেভেলপার এলাকা</p>
          <h1 className="text-2xl font-bold">ডেভেলপার নিয়ন্ত্রণকেন্দ্র</h1>
        </div>
      </div>
      <p className="text-sm text-slate-200">এই নিয়ন্ত্রণকেন্দ্রটি শুধুমাত্র সক্রিয় ডেভেলপার অ্যাকাউন্ট-এর জন্য। সাধারণ ব্যবহারকারী ও বিভাগীয় প্রধানের অ্যাকাউন্ট তালিকায় আপনার পরিচয় প্রকাশ করা হয় না।</p>
    </div>

    <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
      <h2 className="font-bold text-stone-900 flex items-center gap-2"><KeyRound className="w-4 h-4 text-emerald-800" /> ডেভেলপার অ্যাকাউন্ট</h2>
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">নাম</p><p className="font-semibold break-words">{currentUser.full_name}</p></div>
        <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">ইমেইল</p><p className="font-semibold break-all">{currentUser.email}</p></div>
        <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">অ্যাকাউন্ট অবস্থা</p><p className="font-semibold">সক্রিয়</p></div>
        <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">অ্যাক্সেস স্তর</p><p className="font-semibold">শুধু ডেভেলপার</p></div>
      </div>
    </section>

    <section className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Eye className="w-5 h-5 text-emerald-800" />
        <h2 className="font-bold text-stone-900">ভূমিকা প্রিভিউ</h2>
        <span className="ml-auto rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">নিরাপদ · শুধু-পাঠ</span>
      </div>
      <p className="text-xs leading-relaxed text-stone-600">প্রকৃত ভূমিকা পরিবর্তন না করে শিক্ষার্থী ও শিক্ষক ড্যাশবোর্ডের পুরোনো ও নতুন বিন্যাস তুলনা করুন। এই প্রিভিউতে বাস্তব ব্যবহারকারীর তথ্য বা সার্ভার-সংক্রান্ত কোনো কার্যক্রম ব্যবহার হবে না।</p>
      <div className="grid sm:grid-cols-2 gap-2">
        <button type="button" onClick={onPreviewStudent} className="w-full rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 flex items-center justify-center gap-2">
          <Eye className="w-4 h-4" /> শিক্ষার্থী প্যানেল দেখুন
        </button>
        <button type="button" onClick={onPreviewTeacher} className="w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 flex items-center justify-center gap-2">
          <Eye className="w-4 h-4" /> শিক্ষক প্যানেল দেখুন
        </button>
      </div>
    </section>

    <section className="space-y-3">
      <h2 className="font-bold text-stone-900">বিভাগ পরিচালনা</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        <button onClick={() => onNavigate('admin-accounts')} className="text-left bg-white border border-stone-200 hover:border-emerald-700 rounded-xl p-4 flex items-center gap-3">
          <Users className="w-5 h-5 text-emerald-800" /><span><strong className="block text-sm">অ্যাকাউন্ট ও ভূমিকা</strong><span className="text-xs text-stone-500">বিভাগীয় প্রধান নিয়োগ ও সাধারণ অ্যাকাউন্ট পরিচালনা</span></span>
        </button>
        <button onClick={() => onNavigate('admin-teachers')} className="text-left bg-white border border-stone-200 hover:border-emerald-700 rounded-xl p-4 flex items-center gap-3">
          <GraduationCap className="w-5 h-5 text-emerald-800" /><span><strong className="block text-sm">শিক্ষক ব্যবস্থাপনা</strong><span className="text-xs text-stone-500">শিক্ষক তালিকা ও পরিচিতি</span></span>
        </button>
        <button onClick={() => onNavigate('admin-settings')} className="text-left bg-white border border-stone-200 hover:border-emerald-700 rounded-xl p-4 flex items-center gap-3">
          <Settings className="w-5 h-5 text-emerald-800" /><span><strong className="block text-sm">বিভাগীয় সেটিংস</strong><span className="text-xs text-stone-500">পোর্টালের বিভাগীয় কনফিগারেশন</span></span>
        </button>
      </div>
    </section>
    <p className="text-xs text-stone-500">নিরাপত্তা: এই পাতার প্রবেশ-নিয়ন্ত্রণ পর্দার স্তরের অতিরিক্ত সুরক্ষা। প্রকৃত অনুমতি সার্ভার-নিয়ন্ত্রিত লগইন, ডেটাবেস ট্রিগার এবং Row Level Security দ্বারা নিয়ন্ত্রিত হয়।</p>
  </div>
);

import React from 'react';
import { UserProfile } from '../../types';
import { BookOpen, Bell, CalendarDays, MessageSquare, ShieldCheck, GraduationCap, Users } from 'lucide-react';

interface TeacherDashboardProps {
  currentUser: UserProfile;
  onNavigate: (view: string) => void;
  compactLayout?: boolean;
}

const actions = [
  { id: 'notices', title: 'বিভাগীয় নোটিশ', description: 'প্রকাশিত নোটিশ ও জরুরি ঘোষণা দেখুন', icon: Bell },
  { id: 'course-management', title: 'কোর্স ব্যবস্থাপনা', description: 'কোর্স যোগ, সম্পাদনা ও আর্কাইভ করুন', icon: BookOpen },
  { id: 'routine', title: 'ক্লাস রুটিন', description: 'বিভাগের সাপ্তাহিক ক্লাস সূচি দেখুন', icon: CalendarDays },
  { id: 'materials', title: 'স্টাডি ম্যাটেরিয়াল', description: 'শিক্ষাসামগ্রী ও একাডেমিক রিসোর্স দেখুন', icon: BookOpen },
  { id: 'admin-students', title: 'শিক্ষার্থী ব্যবস্থাপনা', description: 'শিক্ষার্থীদের তথ্য হালনাগাদ ও অ্যাকাউন্ট সক্রিয়/নিষ্ক্রিয় করুন', icon: Users },
  { id: 'chat', title: 'শিক্ষক যোগাযোগ', description: 'বিভাগীয় যোগাযোগ ও বার্তা ব্যবহার করুন', icon: MessageSquare },
];

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ currentUser, onNavigate, compactLayout = false }) => (
  <div className={(compactLayout ? "max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5" : "max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6") + " dark:[&_.bg-white]:!bg-stone-900 dark:[&_.text-stone-900]:!text-stone-100 dark:[&_.text-stone-800]:!text-stone-200 dark:[&_.text-stone-700]:!text-stone-300 dark:[&_.text-stone-600]:!text-stone-300 dark:[&_.text-stone-500]:!text-stone-400 dark:[&_.border-stone-200]:!border-stone-700 dark:[&_.bg-emerald-50]:!bg-emerald-950 dark:[&_.text-emerald-800]:!text-emerald-300 dark:[&_.border-emerald-100]:!border-emerald-800"}>
    <section className={compactLayout ? "rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 sm:p-6 border border-emerald-800 shadow-sm" : "rounded-2xl bg-gradient-to-r from-emerald-900 to-teal-950 text-white p-6 sm:p-8 border border-emerald-800 shadow-md"}>
      <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold mb-3">
        <GraduationCap className="w-4 h-4" />
        <span>মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ</span>
      </div>
      <h1 className={compactLayout ? "text-xl sm:text-2xl font-bold font-serif-bn" : "text-2xl sm:text-3xl font-bold font-serif-bn"}>স্বাগতম, {currentUser.full_name}</h1>
      <p className="mt-2 text-sm text-emerald-100">শিক্ষক ড্যাশবোর্ড</p>
      <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs">
        <ShieldCheck className="w-4 h-4 text-emerald-300" />
        <span>শিক্ষক অ্যাকাউন্ট · বিভাগীয় প্রশাসনিক অনুমতি ছাড়া প্রশাসনিক সেটিংস পরিবর্তন করা যাবে না</span>
      </div>
    </section>

    <section className="space-y-3">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-stone-900 font-serif-bn">শিক্ষক কার্যক্রম</h2>
        <p className="text-sm text-stone-500 mt-1">আপনার প্রয়োজনীয় বিভাগীয় সেবা দ্রুত ব্যবহার করুন।</p>
      </div>
      <div className={compactLayout ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3" : "grid grid-cols-1 sm:grid-cols-2 gap-4"}>
        {actions.map(({ id, title, description, icon: Icon }) => (
          <button key={id} type="button" onClick={() => onNavigate(id)}
            className={compactLayout ? "text-left bg-white rounded-xl border border-stone-200 p-5 min-h-[148px] shadow-xs hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 transition-all" : "text-left bg-white rounded-xl border border-stone-200 p-5 hover:border-emerald-300 hover:shadow-sm transition-all"}>
            <div className={compactLayout ? "w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center mb-3 ring-1 ring-emerald-100" : "w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center mb-3"}>
              <Icon className="w-5 h-5" />
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-stone-900">{title}</h3>
            <p className="text-sm text-stone-500 mt-1 leading-relaxed">{description}</p>
          </button>
        ))}
      </div>
    </section>
  </div>
);

import React, { useEffect } from 'react';
import { UserProfile } from '../../types';
import { toBengaliNumber } from '../../lib/utils/bengali';
import {
  X,
  Home,
  Bell,
  Calendar,
  BookOpen,
  MessageSquare,
  UserCheck,
  Users,
  FileText,
  Settings,
  Edit3,
  LogOut,
  LogIn,
  UserPlus,
  GraduationCap,
  ChevronRight,
  ShieldCheck,
  KeyRound,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';

interface VerticalMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentView: string;
  onNavigate: (view: string) => void;
  currentUser: UserProfile | null;
  onLogout: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenProfileEdit: () => void;
  onOpenChangePassword: () => void;
  onOpenVerification: () => void;
  themePreference: 'light' | 'dark' | 'system';
  onThemePreferenceChange: (preference: 'light' | 'dark' | 'system') => void;
}

export const VerticalMenuDrawer: React.FC<VerticalMenuDrawerProps> = ({
  isOpen,
  onClose,
  currentView,
  onNavigate,
  currentUser,
  onLogout,
  onOpenLogin,
  onOpenRegister,
  onOpenProfileEdit,
  onOpenChangePassword,
  onOpenVerification,
  themePreference,
  onThemePreferenceChange,
}) => {
  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const isStudent = currentUser?.role === 'student';
  const isTeacher = currentUser?.role === 'teacher';

  // Handle ESC key to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Prevent background scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleItemClick = (viewId: string) => {
    onNavigate(viewId);
    onClose();
  };

  const publicMenuItems = [
    {
      id: 'home',
      label: 'প্রধান পাতা (হোম)',
      desc: 'দর্শন বিভাগের সামগ্রিক ওভারভিউ ও পরিচিতি',
      icon: Home,
    },
    {
      id: 'teachers',
      label: 'শিক্ষক পরিচিতি',
      desc: 'দর্শন বিভাগের সকল সক্রিয় শিক্ষকের পরিচয় ও যোগ্যতা',
      icon: Users,
    },
    {
      id: 'notices',
      label: 'নোটিশ বোর্ড',
      desc: 'জরুরি বিজ্ঞপ্তি, ছুটির ঘোষণা ও পরীক্ষার নোটিশ',
      icon: Bell,
    },
    {
      id: 'routine',
      label: 'ক্লাস রুটিন',
      desc: 'সাপ্তাহিক ক্লাসের সময়সূচী ও কক্ষ নম্বর',
      icon: Calendar,
    },
    {
      id: 'materials',
      label: 'স্টাডি ম্যাটেরিয়াল',
      desc: 'লেকচার শিট, হ্যান্ডআউট ও সহায়ক বই',
      icon: BookOpen,
    },
  ];

  const communicationItems = [
    {
      id: 'chat',
      label: isAdmin ? 'শিক্ষকের বার্তা ও নির্দেশনা' : 'শিক্ষকের বার্তা ও যোগাযোগ',
      desc: isAdmin ? 'শিক্ষার্থীদের নির্দেশনা প্রদান ও প্রশ্নের উত্তর দিন' : 'শিক্ষকের জরুরি নোটিশ ও শিক্ষকের নিকট প্রশ্ন পাঠান',
      icon: MessageSquare,
      show: Boolean(currentUser),
    },
  ];

  const studentMenuItems = [
    {
      id: 'student-dashboard',
      label: 'শিক্ষার্থী পোর্টাল ও উপস্থিতি',
      desc: 'ব্যক্তিগত উপস্থিতির হার, ক্লাসের রেকর্ড ও প্রোফাইল',
      icon: UserCheck,
      show: isStudent,
    },
  ];

  const adminMenuItems = [
    {
      id: 'developer-console',
      label: 'ডেভেলপার নিয়ন্ত্রণকেন্দ্র',
      desc: 'গোপন ডেভেলপার নিয়ন্ত্রণকেন্দ্র',
      icon: ShieldCheck,
      show: currentUser?.role === 'super_admin',
    },
    {
      id: 'admin-dashboard',
      label: 'প্রশাসনিক ড্যাশবোর্ড',
      desc: 'বিভাগের সামগ্রিক পরিসংখ্যান ও প্রধান কার্যক্রম',
      icon: Users,
      show: isAdmin && currentUser?.role !== 'super_admin',
    },
    {
      id: 'course-management',
      label: 'কোর্স ব্যবস্থাপনা',
      desc: 'কোর্স যোগ, সম্পাদনা, আর্কাইভ ও মুছে ফেলা',
      icon: BookOpen,
      show: ['department_admin', 'super_admin'].includes(currentUser?.role || ''),
    },
    {
      id: 'session-management',
      label: 'সেশন ব্যবস্থাপনা',
      desc: 'সেশন যোগ, সম্পাদনা, আর্কাইভ ও মুছে ফেলা',
      icon: Calendar,
      show: ['department_admin', 'super_admin'].includes(currentUser?.role || ''),
    },
    {
      id: 'admin-attendance',
      label: 'দৈনিক হাজিরা গ্রহণ',
      desc: isTeacher ? 'যেকোনো সক্রিয় কোর্সে নতুন হাজিরা জমা দিন' : 'রোল ধরে শিক্ষার্থীদের দৈনিক ক্লাসে উপস্থিতি গ্রহণ ও ব্যবস্থাপনা',
      icon: UserCheck,
      show: isAdmin || isTeacher,
    },
    {
      id: 'admin-reports',
      label: 'উপস্থিতি ও অভিভাবক রিপোর্ট',
      desc: 'উপস্থিতির হার বিশ্লেষণ ও অনুপস্থিতদের অভিভাবককে রিপোর্ট',
      icon: FileText,
      show: isAdmin,
    },
    {
      id: 'admin-students',
      label: 'শিক্ষার্থী ব্যবস্থাপনা',
      desc: 'শিক্ষার্থীদের তথ্য, রোল নম্বর ও অভিভাবকের যোগাযোগ তালিকা',
      icon: Users,
      show: isAdmin,
    },
    {
      id: 'admin-settings',
      label: 'বিভাগীয় সেটিংস ও রুলস',
      desc: 'উপস্থিতি হার, লেইট ক্রেডিট ও সেশন কনফিগারেশন',
      icon: Settings,
      show: isAdmin,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-out Drawer Panel (Right-side triggered by 3-dot) */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white dark:bg-stone-900 shadow-2xl flex flex-col border-l border-stone-200 dark:border-stone-700 animate-in slide-in-from-right duration-200">
          {/* Drawer Header */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <GraduationCap className="w-5 h-5 text-emerald-200" />
              </div>
              <div>
                <h3 className="font-bold text-base font-serif-bn tracking-tight">
                  মেনু
                </h3>
                <p className="text-xs text-emerald-200">
                  মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="মেনু বন্ধ করুন"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="মেনু বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Status Bar inside Menu */}
          <div className="p-3.5 bg-stone-50 dark:bg-stone-800 border-b border-stone-200 dark:border-stone-700 text-xs">
            {currentUser ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-800 text-white flex items-center justify-center font-bold font-serif-bn">
                      {currentUser.full_name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-bold text-stone-900 dark:text-stone-100 leading-tight">
                        {currentUser.full_name}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {isAdmin ? (
                          <span className="text-emerald-700 font-medium flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> {currentUser.role === 'super_admin' ? 'ডেভেলপার' : 'বিভাগীয় প্রধান'}
                          </span>
                        ) : isTeacher ? (
                          <span className="text-emerald-700 font-medium">শিক্ষক অ্যাকাউন্ট</span>
                        ) : (
                          <span>রোল: {toBengaliNumber(currentUser.roll_number)} · {currentUser.semester || 'শিক্ষার্থী'}</span>
                        )}
                      </p>
                    </div>
                  </div>
                  
                </div>

              </div>
            ) : (
              <div className="flex items-center">
                <span className="text-stone-600 font-medium">কোনো ব্যবহারকারী লগইন নেই</span>
              </div>
            )}
          </div>

          {/* Drawer Scrollable Navigation Items */}
          <div className="flex-1 overflow-y-auto bg-stone-50 p-4 space-y-6 transition-colors dark:bg-stone-900">
            {/* General Navigation */}
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 mb-2 px-2">
                সাধারণ সেকশনসমূহ
              </div>
              <div className="space-y-1">
                {publicMenuItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleItemClick(item.id)}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-2xs font-semibold dark:bg-emerald-950/60 dark:text-emerald-100 dark:border-emerald-800'
                          : 'text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent dark:text-stone-200 dark:hover:bg-stone-800 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-emerald-800 text-white'
                              : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs sm:text-sm font-medium">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 ${isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-stone-300 dark:text-stone-600'}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Messaging / Directives */}
            {currentUser && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 mb-2 px-2">
                  যোগাযোগ ও দিকনির্দেশনা
                </div>
                <div className="space-y-1">
                  {communicationItems
                    .filter((item) => item.show)
                    .map((item) => {
                      const Icon = item.icon;
                      const isActive = currentView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-2xs font-semibold dark:bg-emerald-950/60 dark:text-emerald-100 dark:border-emerald-800'
                              : 'text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent dark:text-stone-200 dark:hover:bg-stone-800 dark:hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-800 text-white'
                                  : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-xs sm:text-sm font-medium">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className={`w-4 h-4 ${isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-stone-300 dark:text-stone-600'}`} />
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Student Specific */}
            {isStudent && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 mb-2 px-2">
                  শিক্ষার্থী কর্নার
                </div>
                <div className="space-y-1">
                  {studentMenuItems
                    .filter((item) => item.show)
                    .map((item) => {
                      const Icon = item.icon;
                      const isActive = currentView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-2xs font-semibold dark:bg-emerald-950/60 dark:text-emerald-100 dark:border-emerald-800'
                              : 'text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent dark:text-stone-200 dark:hover:bg-stone-800 dark:hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-800 text-white'
                                  : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-xs sm:text-sm font-medium">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className={`w-4 h-4 ${isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-stone-300 dark:text-stone-600'}`} />
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Teacher Specific */}
            {isTeacher && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-2 px-2">শিক্ষক কর্নার</div>
                <button type="button" onClick={() => handleItemClick('teacher-dashboard')} className="w-full flex items-center justify-between p-2.5 rounded-xl text-left text-stone-700 hover:bg-stone-50 border border-transparent">
                  <div className="flex items-center gap-3"><div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center"><GraduationCap className="w-4 h-4" /></div><div><div className="text-xs sm:text-sm font-medium">শিক্ষক ড্যাশবোর্ড</div><div className="text-[11px] text-stone-500 dark:text-stone-400">শিক্ষক কার্যক্রম ও বিভাগীয় সেবা</div></div></div>
                  <ChevronRight className="w-4 h-4 text-stone-300" />
                </button>
              </div>
            )}

            {/* Staff management */}
            {(isAdmin || isTeacher) && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-2 px-2 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>প্রশাসনিক পরিচালনা (বিভাগীয় প্রধান)</span>
                </div>
                <div className="space-y-1">
                  {adminMenuItems
                    .filter((item) => item.show)
                    .map((item) => {
                      const Icon = item.icon;
                      const isActive = currentView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-2xs font-semibold dark:bg-emerald-950/60 dark:text-emerald-100 dark:border-emerald-800'
                              : 'text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent dark:text-stone-200 dark:hover:bg-stone-800 dark:hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-800 text-white'
                                  : 'bg-emerald-100/60 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-xs sm:text-sm font-medium">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className={`w-4 h-4 ${isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-stone-300 dark:text-stone-600'}`} />
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Account & Security Section */}
            {currentUser && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 mb-2 px-2 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                  <span>অ্যাকাউন্ট ও নিরাপত্তা</span>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate(currentUser.role === 'super_admin' ? 'developer-console' : isAdmin ? 'admin-dashboard' : isTeacher ? 'teacher-dashboard' : 'student-dashboard');
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center shrink-0"><GraduationCap className="w-4 h-4" /></div>
                      <div><div className="text-xs sm:text-sm font-medium">ড্যাশবোর্ড</div><div className="text-[11px] text-stone-500 dark:text-stone-400">নিজস্ব পোর্টালে ফিরে যান</div></div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-stone-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfileEdit();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center shrink-0"><Edit3 className="w-4 h-4" /></div>
                      <div><div className="text-xs sm:text-sm font-medium">প্রোফাইল এডিট</div><div className="text-[11px] text-stone-500 dark:text-stone-400">নাম, ইমেইল, মোবাইল ও ঠিকানা হালনাগাদ করুন</div></div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-stone-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChangePassword();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs sm:text-sm font-medium">
                          পাসওয়ার্ড পরিবর্তন করুন
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                          বর্তমান পাসওয়ার্ড যাচাই করে নতুন পাসওয়ার্ড দিন
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-stone-300" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVerification();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all text-stone-700 hover:bg-stone-50 hover:text-stone-900 border border-transparent cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        (currentUser.email_verified || currentUser.phone_verified) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs sm:text-sm font-medium flex items-center gap-1.5">
                          <span>অ্যাকাউন্ট যাচাই</span>
                          {(currentUser.email_verified || currentUser.phone_verified) ? (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full font-semibold">ভেরিফাইড ✓</span>
                          ) : (
                            <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded-full font-semibold">অসম্পূর্ণ !</span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                          {(currentUser.email_verified || currentUser.phone_verified) ? 'অন্তত একটি মাধ্যম যাচাইকৃত' : 'ইমেইল বা মোবাইল যাচাই করুন'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-stone-300" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Compact theme selector */}
          <div className="border-t border-stone-200 bg-white px-3 py-3 dark:border-stone-700 dark:bg-stone-900 sm:px-4">
            <div className="mb-2 px-1">
              <span className="text-xs font-semibold tracking-wide text-stone-700 dark:text-stone-200">Theme</span>
            </div>
            <div className="relative grid grid-cols-3 gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-stone-700 dark:bg-stone-800">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-1 top-1 w-[calc((100%-0.5rem)/3)] rounded-lg shadow-sm transition-all duration-300 ease-in-out ${themePreference === 'light'
                  ? 'left-1 bg-gradient-to-br from-emerald-50 to-amber-50 ring-1 ring-emerald-200/80 dark:from-emerald-950/80 dark:to-amber-950/50 dark:ring-emerald-800/70'
                  : themePreference === 'dark'
                    ? 'left-[calc(33.333%+0.083rem)] bg-gradient-to-br from-emerald-950 to-indigo-950 ring-1 ring-emerald-800/80 shadow-emerald-950/40'
                    : 'left-[calc(66.666%+0.166rem)] bg-gradient-to-br from-slate-50 to-emerald-50 ring-1 ring-slate-300/80 dark:from-slate-700 dark:to-emerald-950/70 dark:ring-slate-600/80'
                }`}
              />
              {([
                { value: 'light', label: 'Light', Icon: Sun, active: 'text-emerald-800 dark:text-emerald-200' },
                { value: 'dark', label: 'Dark', Icon: Moon, active: 'text-emerald-100' },
                { value: 'system', label: 'System', Icon: Monitor, active: 'text-slate-700 dark:text-emerald-100' },
              ] as const).map(({ value, label, Icon, active }) => {
                const isActive = themePreference === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onThemePreferenceChange(value)}
                    aria-pressed={isActive}
                    className={`relative z-10 inline-flex min-w-0 min-h-10 items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:gap-1.5 sm:px-2 sm:text-xs ${isActive ? active : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'}`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 bg-stone-50 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-700 space-y-2">
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="w-full min-h-11 py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-200 dark:border-rose-500/30"
              >
                <LogOut className="w-4 h-4 text-rose-600 dark:text-rose-300" />
                <span>লগআউট</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRegister();
                  }}
                  className="py-2 px-3 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-xl hover:bg-stone-100 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>নিবন্ধন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLogin();
                  }}
                  className="py-2 px-3 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>লগইন করুন</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

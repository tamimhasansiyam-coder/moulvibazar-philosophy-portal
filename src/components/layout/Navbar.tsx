import React from 'react';
import { UserProfile } from '../../types';
import { 
  Home, 
  Bell, 
  Calendar, 
  BookOpen, 
  MessageSquare, 
  UserCheck, 
  Users, 
  MoreVertical 
} from 'lucide-react';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  currentUser: UserProfile | null;
  onOpenVerticalMenu: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ 
  currentView, 
  onNavigate, 
  currentUser,
  onOpenVerticalMenu 
}) => {
  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const isStudent = currentUser?.role === 'student';
  const isTeacher = currentUser?.role === 'teacher';

  const primaryItems = [
    { id: 'home', label: 'প্রধান পাতা', icon: Home, show: true },
    { id: 'notices', label: 'নোটিশ বোর্ড', icon: Bell, show: true },
    { id: 'routine', label: 'ক্লাস রুটিন', icon: Calendar, show: true },
    { id: 'materials', label: 'স্টাডি ম্যাটেরিয়াল', icon: BookOpen, show: true },
    { id: 'chat', label: isAdmin ? 'শিক্ষকের বার্তা' : 'শিক্ষকের বার্তা', icon: MessageSquare, show: Boolean(currentUser) },
    { id: 'student-dashboard', label: 'শিক্ষার্থী পোর্টাল', icon: UserCheck, show: isStudent },
    { id: 'teacher-dashboard', label: 'শিক্ষক ড্যাশবোর্ড', icon: UserCheck, show: isTeacher },
    { id: 'admin-dashboard', label: 'প্রশাসনিক ড্যাশবোর্ড', icon: Users, show: isAdmin },
  ];

  return (
    <nav className="hidden md:block bg-stone-900 text-stone-300 border-b border-stone-800 shadow-inner">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between py-1.5 gap-2">
          {/* Left Side: 3-Dot Menu Button first, followed by primary navigation items */}
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onOpenVerticalMenu}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer group mr-1"
              title="সকল মেনুর তালিকা দেখতে ক্লিক করুন"
            >
              <MoreVertical className="w-4 h-4 text-emerald-300 group-hover:scale-110 transition-transform" />
              <span>মেনু</span>
            </button>

            {primaryItems
              .filter((item) => item.show)
              .map((item) => {
                const Icon = item.icon;
                const isActive = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-emerald-800 text-white font-semibold shadow-xs'
                        : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isActive ? 'text-emerald-300' : 'text-stone-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      </div>
    </nav>
  );
};

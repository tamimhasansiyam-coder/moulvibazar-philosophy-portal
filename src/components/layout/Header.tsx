import React from 'react';
import { UserProfile } from '../../types';
import { 
  GraduationCap,
  MoreVertical,
  ArrowLeft
} from 'lucide-react';

interface HeaderProps {
  currentUser: UserProfile | null;
  onLogout: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onNavigate: (view: string) => void;
  onOpenProfileEdit: () => void;
  onOpenVerticalMenu: () => void;
  currentView: string;
  canGoBack: boolean;
  onBack: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  onNavigate,
  onOpenVerticalMenu,
  canGoBack,
  onBack,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-white/50 bg-white/80 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-4">
        {/* Back navigation and institutional brand */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {canGoBack && (
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-emerald-50 hover:border-emerald-300 text-stone-700 hover:text-emerald-900 transition-colors"
              aria-label="আগের পৃষ্ঠায় ফিরে যান"
              title="ফিরে যান"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="hidden sm:inline text-xs font-semibold">ফিরে যান</span>
            </button>
          )}
          <div 
          onClick={() => onNavigate('home')} 
          className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group select-none min-w-0"
          title="প্রধান পাতায় ফিরে যান"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-emerald-800 via-emerald-900 to-teal-950 flex items-center justify-center text-white shadow-md border border-emerald-700/60 group-hover:scale-105 transition-transform shrink-0">
            <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-200" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold font-serif-bn text-emerald-900 tracking-tight leading-tight truncate sm:whitespace-normal dark:text-emerald-200">
              দর্শন বিভাগ
            </h1>
            <h2 className="text-[11px] sm:text-xs md:text-sm font-semibold font-serif-bn text-stone-600 leading-snug dark:text-slate-200">
              মৌলভীবাজার সরকারি কলেজ
            </h2>
          </div>
          </div>
        </div>

        {/* Single Clean 3-Dot (Menu) Icon on the Right Side - Only icon, no text label, no extra login button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenVerticalMenu}
            className="relative p-2 sm:p-2.5 bg-stone-100 hover:bg-emerald-50 text-stone-800 hover:text-emerald-950 border border-stone-300 hover:border-emerald-300 rounded-xl transition-all cursor-pointer shadow-2xs group focus:outline-none focus:ring-2 focus:ring-emerald-700/40 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-700"
            aria-label="সকল মেনু ও সেটিংস (৩-ডট)"
            title="মেনু খুলুন"
          >
            <MoreVertical className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-800 group-hover:scale-110 transition-transform" />
            {/* Active login indicator dot */}
            {currentUser && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-emerald-600 border-2 border-white rounded-full ring-1 ring-white dark:border-slate-900 dark:ring-slate-900" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

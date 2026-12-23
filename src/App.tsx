import React, { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { getCurrentAuthProfile, signOut } from './lib/supabase/auth';
import { supabase } from './lib/supabase/client';
import { UserProfile } from './types';
import { RolePreviewWorkspace } from './components/preview/RolePreviewWorkspace';
const Header = lazy(() => import('./components/layout/Header').then((module) => ({ default: module.Header })));
const Footer = lazy(() => import('./components/layout/Footer').then((module) => ({ default: module.Footer })));
const HomePage = lazy(() => import('./components/public/HomePage').then((module) => ({ default: module.HomePage })));
const TeacherDirectoryPage = lazy(() => import('./components/public/TeacherDirectoryPage').then((module) => ({ default: module.TeacherDirectoryPage })));
const LoginForm = lazy(() => import('./components/auth/LoginForm').then((module) => ({ default: module.LoginForm })));
const RegistrationChoice = lazy(() => import('./components/auth/RegistrationChoice').then((module) => ({ default: module.RegistrationChoice })));
const RegisterForm = lazy(() => import('./components/auth/RegisterForm').then((module) => ({ default: module.RegisterForm })));
const TeacherRegisterForm = lazy(() => import('./components/auth/TeacherRegisterForm').then((module) => ({ default: module.TeacherRegisterForm })));
const StudentDashboard = lazy(() => import('./components/student/StudentDashboard').then((module) => ({ default: module.StudentDashboard })));
const TeacherDashboard = lazy(() => import('./components/teacher/TeacherDashboard').then((module) => ({ default: module.TeacherDashboard })));
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const DeveloperDashboard = lazy(() => import('./components/developer/DeveloperDashboard').then((module) => ({ default: module.DeveloperDashboard })));
const CourseManagement = lazy(() => import('./components/admin/CourseManagement').then((module) => ({ default: module.CourseManagement })));
const AcademicSessionManagement = lazy(() => import('./components/admin/AcademicSessionManagement').then((module) => ({ default: module.AcademicSessionManagement })));
const AttendanceManager = lazy(() => import('./components/admin/AttendanceManager').then((module) => ({ default: module.AttendanceManager })));
const AttendanceReports = lazy(() => import('./components/admin/AttendanceReports').then((module) => ({ default: module.AttendanceReports })));
const StudentManagement = lazy(() => import('./components/admin/StudentManagement').then((module) => ({ default: module.StudentManagement })));
const DepartmentSettings = lazy(() => import('./components/admin/DepartmentSettings').then((module) => ({ default: module.DepartmentSettings })));
const TeacherManagement = lazy(() => import('./components/admin/TeacherManagement').then((module) => ({ default: module.TeacherManagement })));
const AccountRoleManagement = lazy(() => import('./components/admin/AccountRoleManagement').then((module) => ({ default: module.AccountRoleManagement })));
const NoticeList = lazy(() => import('./components/notices/NoticeList').then((module) => ({ default: module.NoticeList })));
const NoticeDetail = lazy(() => import('./components/notices/NoticeDetail').then((module) => ({ default: module.NoticeDetail })));
const ClassRoutineView = lazy(() => import('./components/routine/ClassRoutineView').then((module) => ({ default: module.ClassRoutineView })));
const StudyMaterialsView = lazy(() => import('./components/materials/StudyMaterialsView').then((module) => ({ default: module.StudyMaterialsView })));
const ClassChatView = lazy(() => import('./components/chat/ClassChatView').then((module) => ({ default: module.ClassChatView })));
const ProfileEditModal = lazy(() => import('./components/common/ProfileEditModal').then((module) => ({ default: module.ProfileEditModal })));
const ChangePasswordModal = lazy(() => import('./components/common/ChangePasswordModal').then((module) => ({ default: module.ChangePasswordModal })));
const EmailVerificationModal = lazy(() => import('./components/auth/EmailVerificationModal').then((module) => ({ default: module.EmailVerificationModal })));
const VerticalMenuDrawer = lazy(() => import('./components/layout/VerticalMenuDrawer').then((module) => ({ default: module.VerticalMenuDrawer })));

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [currentView, setCurrentView] = useState<string>('home');
  const [previewLayout, setPreviewLayout] = useState<'classic' | 'compact'>('classic');
  const [previewSubView, setPreviewSubView] = useState('dashboard');
  const [viewHistory, setViewHistory] = useState<string[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [themePreference, setThemePreference] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      const saved = localStorage.getItem('mgc-theme-preference');
      return saved === 'dark' || saved === 'system' || saved === 'light' ? saved : 'system';
    } catch {
      return 'system';
    }
  });

  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = themePreference === 'dark' || (themePreference === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    };
    applyTheme();
    try { localStorage.setItem('mgc-theme-preference', themePreference); } catch { /* Storage may be unavailable. */ }
    if (themePreference === 'system') media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [themePreference]);

  // Modals & Drawers
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showRegistrationChoice, setShowRegistrationChoice] = useState(false);
  const [showTeacherRegisterModal, setShowTeacherRegisterModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [pendingApprovalNotice, setPendingApprovalNotice] = useState(false);
  const [showVerticalMenu, setShowVerticalMenu] = useState(false);
  const overlayHistoryOpen = useRef(false);
  const suppressNextPop = useRef(false);
  const anyOverlayOpen = showLoginModal || showRegisterModal || showRegistrationChoice || showTeacherRegisterModal || showProfileModal || showChangePasswordModal || showVerificationModal || pendingApprovalNotice || showVerticalMenu;

  const closeOverlay = (close: () => void) => {
    close();
    if (overlayHistoryOpen.current && window.history.state?.portalOverlay) {
      overlayHistoryOpen.current = false;
      suppressNextPop.current = true;
      window.history.back();
    }
  };

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !anyOverlayOpen) return;
      event.preventDefault();
      if (showVerticalMenu) closeOverlay(() => setShowVerticalMenu(false));
      else if (showChangePasswordModal) closeOverlay(() => { setShowChangePasswordModal(false); setIsPasswordRecovery(false); });
      else if (showVerificationModal) closeOverlay(() => setShowVerificationModal(false));
      else if (showProfileModal) closeOverlay(() => setShowProfileModal(false));
      else if (showTeacherRegisterModal) closeOverlay(() => setShowTeacherRegisterModal(false));
      else if (showRegistrationChoice) closeOverlay(() => setShowRegistrationChoice(false));
      else if (showRegisterModal) closeOverlay(() => setShowRegisterModal(false));
      else if (showLoginModal) closeOverlay(() => setShowLoginModal(false));
      else if (pendingApprovalNotice) closeOverlay(() => setPendingApprovalNotice(false));
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [anyOverlayOpen, showVerticalMenu, showChangePasswordModal, showVerificationModal, showProfileModal, showTeacherRegisterModal, showRegisterModal, showLoginModal, pendingApprovalNotice]);

  // Restore only a server-verified Supabase session.
  useEffect(() => {
    let mounted = true;
    let authEventVersion = 0;

    const restoreSession = async (version: number) => {
      const result = await getCurrentAuthProfile();
      if (!mounted || version !== authEventVersion) return;
      if (result.success && result.user) {
        setCurrentUser(result.user);
      } else if (result.message?.includes('অনুমোদনের অপেক্ষায়')) {
        setPendingApprovalNotice(true);
        void signOut();
      }
    };

    void restoreSession(authEventVersion);

    let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
    const authListener = supabase?.auth.onAuthStateChange((event) => {
      authEventVersion += 1;
      const eventVersion = authEventVersion;

      if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setCurrentView('home');
        setViewHistory([]);
        setShowLoginModal(false);
        setShowRegisterModal(false);
        setShowRegistrationChoice(false);
        setShowTeacherRegisterModal(false);
        setShowProfileModal(false);
        setShowChangePasswordModal(false);
        setIsPasswordRecovery(false);
        return;
      }

      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        // Defer Supabase queries until the auth-state callback has completed.
        recoveryTimer = setTimeout(() => {
          void restoreSession(eventVersion);
        }, 0);
      }

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setShowChangePasswordModal(true);
        // Defer the profile query until Supabase finishes its auth-state callback.
        recoveryTimer = setTimeout(() => {
          void restoreSession(eventVersion);
        }, 0);
      }
    });

    return () => {
      mounted = false;
      if (recoveryTimer) clearTimeout(recoveryTimer);
      authListener?.data.subscription.unsubscribe();
    };
  }, []);

  // Android/browser Back closes an open modal or drawer before changing pages.
  useEffect(() => {
    if (anyOverlayOpen && !overlayHistoryOpen.current) {
      window.history.pushState({ portalOverlay: true }, '');
      overlayHistoryOpen.current = true;
    } else if (!anyOverlayOpen) {
      overlayHistoryOpen.current = false;
    }
  }, [anyOverlayOpen]);

  useEffect(() => {
    const handleBrowserBack = () => {
      if (suppressNextPop.current) {
        suppressNextPop.current = false;
        return;
      }
      const overlayBackEvent = new Event('portal:beforeback', { cancelable: true });
      window.dispatchEvent(overlayBackEvent);
      if (overlayBackEvent.defaultPrevented) return;

      if (anyOverlayOpen) {
        overlayHistoryOpen.current = false;
        if (showVerticalMenu) setShowVerticalMenu(false);
        else if (showChangePasswordModal) { setShowChangePasswordModal(false); setIsPasswordRecovery(false); }
        else if (showVerificationModal) setShowVerificationModal(false);
        else if (showProfileModal) setShowProfileModal(false);
        else if (showTeacherRegisterModal) setShowTeacherRegisterModal(false);
        else if (showRegistrationChoice) setShowRegistrationChoice(false);
        else if (showRegisterModal) setShowRegisterModal(false);
        else if (showLoginModal) setShowLoginModal(false);
        else if (pendingApprovalNotice) setPendingApprovalNotice(false);
        return;
      }
      setViewHistory((history) => {
        if (history.length === 0) return history;
        const previousView = history[history.length - 1];
        setCurrentView(previousView);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return history.slice(0, -1);
      });
    };
    window.addEventListener('popstate', handleBrowserBack);
    return () => window.removeEventListener('popstate', handleBrowserBack);
  }, [anyOverlayOpen, showVerticalMenu, showChangePasswordModal, showVerificationModal, showProfileModal, showTeacherRegisterModal, showRegisterModal, showLoginModal, pendingApprovalNotice]);

  const handleNavigate = (view: string) => {
    // Route guards
    if (view.startsWith('admin-') && !['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '') && !(['admin-students', 'admin-attendance'].includes(view) && currentUser?.role === 'teacher')) {
      setShowLoginModal(true);
      return;
    }
    if (view === 'developer-console' && currentUser?.role !== 'super_admin') {
      setCurrentView('home');
      return;
    }
    if (['student-preview', 'teacher-preview'].includes(view) && currentUser?.role !== 'super_admin') {
      setCurrentView('home');
      return;
    }
    if (view === 'student-dashboard' && currentUser?.role !== 'student') {
      setShowLoginModal(true);
      return;
    }
    if (view === 'teacher-dashboard' && currentUser?.role !== 'teacher') {
      setShowLoginModal(true);
      return;
    }
    if (['chat', 'notices', 'routine', 'materials', 'course-management', 'session-management'].includes(view) && !currentUser) {
      setShowLoginModal(true);
      return;
    }
    if (['course-management', 'session-management'].includes(view) &&
        !['department_admin', 'super_admin'].includes(currentUser?.role || '')) {
      setCurrentView('home');
      return;
    }

    if (view !== currentView) {
      window.history.pushState({ portalNavigation: true }, '');
      setViewHistory((history) => [...history, currentView]);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    if (anyOverlayOpen) {
      if (showVerticalMenu) closeOverlay(() => setShowVerticalMenu(false));
      else if (showChangePasswordModal) closeOverlay(() => { setShowChangePasswordModal(false); setIsPasswordRecovery(false); });
      else if (showVerificationModal) closeOverlay(() => setShowVerificationModal(false));
      else if (showProfileModal) closeOverlay(() => setShowProfileModal(false));
      else if (showTeacherRegisterModal) closeOverlay(() => setShowTeacherRegisterModal(false));
      else if (showRegisterModal) closeOverlay(() => setShowRegisterModal(false));
      else if (showLoginModal) closeOverlay(() => setShowLoginModal(false));
      else if (pendingApprovalNotice) closeOverlay(() => setPendingApprovalNotice(false));
      return;
    }
    if (viewHistory.length > 0) window.history.back();
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setViewHistory([]);
    setCurrentUser(user);
    setShowLoginModal(false);
    if (user.role === 'super_admin') {
      setCurrentView('developer-console');
    } else if (user.role === 'admin' || user.role === 'department_admin') {
      setCurrentView('admin-dashboard');
    } else if (user.role === 'student') {
      setCurrentView('student-dashboard');
    } else if (user.role === 'teacher') {
      setCurrentView('teacher-dashboard');
    } else {
      setCurrentView('home');
    }
  };

  const handleRegisterSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setShowRegisterModal(false);
    setCurrentView('student-dashboard');
  };

  const handleLogout = async () => {
    await signOut();
    setViewHistory([]);
    setCurrentUser(null);
    setCurrentView('home');
  };

  const handleSelectNotice = (id: string) => {
    if (!currentUser) {
      setShowLoginModal(true);
      return;
    }
    window.history.pushState({ portalNavigation: true }, '');
    setViewHistory((history) => [...history, currentView]);
    setSelectedNoticeId(id);
    setCurrentView('notice-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const studentPreviewUser: UserProfile | null = currentUser?.role === 'super_admin' ? {
    ...currentUser,
    id: 'role-preview-student',
    full_name: 'ডেমো শিক্ষার্থী',
    roll_number: '2023-001',
    reg_number: 'PREVIEW-001',
    session: '2023-24',
    batch: '2023',
    semester: '১ম বর্ষ',
    department: 'দর্শন বিভাগ',
    email: 'student-preview@example.invalid',
    phone: undefined,
    guardian_phone: undefined,
    role: 'student',
    status: 'active',
  } : null;
  const teacherPreviewUser: UserProfile | null = currentUser?.role === 'super_admin' ? {
    ...currentUser,
    id: 'role-preview-teacher',
    full_name: 'ডেমো শিক্ষক',
    email: 'teacher-preview@example.invalid',
    phone: undefined,
    role: 'teacher',
    status: 'active',
    department: 'দর্শন বিভাগ',
  } : null;

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100 font-sans selection:bg-emerald-200 selection:text-emerald-950">
      <Suspense fallback={<div role="status" aria-label="লোড হচ্ছে" className="min-h-screen flex items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-700/20 border-t-emerald-700" /></div>}>
      {/* Header with single 3-dot menu trigger */}
      <Header
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenLogin={() => setShowLoginModal(true)}
        onOpenRegister={() => setShowRegistrationChoice(true)}
        onNavigate={handleNavigate}
        onOpenProfileEdit={() => setShowProfileModal(true)}
        onOpenVerticalMenu={() => setShowVerticalMenu(true)}
        currentView={currentView}
        canGoBack={viewHistory.length > 0}
        onBack={handleBack}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        <Suspense fallback={<div role="status" aria-label="লোড হচ্ছে" className="min-h-[40vh] flex items-center justify-center"><span className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-700/20 border-t-emerald-700" /></div>}>
        {currentView === 'home' && (
          <HomePage
            currentUser={currentUser}
            onNavigate={handleNavigate}
            onOpenLogin={() => setShowLoginModal(true)}
            onOpenRegister={() => setShowRegistrationChoice(true)}
            onSelectNotice={handleSelectNotice}
          />
        )}

        {currentView === 'teachers' && <TeacherDirectoryPage />}

        {currentView === 'notices' && (
          <NoticeList
            currentUser={currentUser}
            onSelectNotice={handleSelectNotice}
          />
        )}

        {currentView === 'notice-detail' && selectedNoticeId && (
          <NoticeDetail
            noticeId={selectedNoticeId}
            currentUser={currentUser}
            onBack={() => setCurrentView('notices')}
            onOpenLogin={() => setShowLoginModal(true)}
          />
        )}

        {currentView === 'course-management' && currentUser && ['department_admin', 'super_admin'].includes(currentUser.role) && (
          <CourseManagement currentUser={currentUser} />
        )}

        {currentView === 'session-management' && currentUser && ['department_admin', 'super_admin'].includes(currentUser.role) && (
          <AcademicSessionManagement />
        )}

        {currentView === 'routine' && (
          <ClassRoutineView currentUser={currentUser} />
        )}

        {currentView === 'materials' && (
          <StudyMaterialsView currentUser={currentUser} />
        )}

        {currentView === 'chat' && (
          <ClassChatView
            currentUser={currentUser}
            onOpenLogin={() => setShowLoginModal(true)}
          />
        )}

        {currentView === 'student-preview' && currentUser?.role === 'super_admin' && studentPreviewUser && (
          <>
            <div className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-6xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex flex-col gap-3 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100" role="status">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">ভূমিকা প্রিভিউ · শিক্ষার্থী</p>
                  <p className="text-xs mt-1">ডেমো শিক্ষার্থী · বাস্তব শিক্ষার্থীর তথ্য ব্যবহার, Supabase-এ তথ্য পড়া/লেখা বা ভূমিকা পরিবর্তন হচ্ছে না।</p>
                </div>
                <button type="button" onClick={() => handleNavigate('developer-console')} className="shrink-0 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800">প্রিভিউ বন্ধ করুন</button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold mr-1">ডিজাইন:</span>
                <button type="button" aria-pressed={previewLayout === 'classic'} onClick={() => setPreviewLayout('classic')} className={previewLayout === 'classic' ? "rounded-lg px-3 py-2 text-xs font-semibold bg-amber-900 text-white" : "rounded-lg px-3 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-950 dark:bg-amber-900/60 dark:border-amber-500/40 dark:text-amber-100"}>পুরোনো বিন্যাস</button>
                <button type="button" aria-pressed={previewLayout === 'compact'} onClick={() => setPreviewLayout('compact')} className={previewLayout === 'compact' ? "rounded-lg px-3 py-2 text-xs font-semibold bg-amber-900 text-white" : "rounded-lg px-3 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-950 dark:bg-amber-900/60 dark:border-amber-500/40 dark:text-amber-100"}>নতুন সংক্ষিপ্ত বিন্যাস</button>
              </div>
            </div>
            {previewSubView === 'dashboard' ? <StudentDashboard currentUser={studentPreviewUser} onNavigate={setPreviewSubView} previewMode compactLayout={previewLayout === 'compact'} /> : <RolePreviewWorkspace role="student" activeView={previewSubView} onNavigate={setPreviewSubView} onDashboard={() => setPreviewSubView('dashboard')} />}
          </>
        )}

        {currentView === 'teacher-preview' && currentUser?.role === 'super_admin' && teacherPreviewUser && (
          <>
            <div className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-6xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex flex-col gap-3 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100" role="status">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">ভূমিকা প্রিভিউ · শিক্ষক</p>
                  <p className="text-xs mt-1">ডেমো শিক্ষক · বাস্তব শিক্ষকের তথ্য ব্যবহার, ভূমিকা পরিবর্তন বা সার্ভার-সংক্রান্ত কোনো কার্যক্রম হচ্ছে না।</p>
                </div>
                <button type="button" onClick={() => handleNavigate('developer-console')} className="shrink-0 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800">প্রিভিউ বন্ধ করুন</button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold mr-1">ডিজাইন:</span>
                <button type="button" aria-pressed={previewLayout === 'classic'} onClick={() => setPreviewLayout('classic')} className={previewLayout === 'classic' ? "rounded-lg px-3 py-2 text-xs font-semibold bg-amber-900 text-white" : "rounded-lg px-3 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-950 dark:bg-amber-900/60 dark:border-amber-500/40 dark:text-amber-100"}>পুরোনো বিন্যাস</button>
                <button type="button" aria-pressed={previewLayout === 'compact'} onClick={() => setPreviewLayout('compact')} className={previewLayout === 'compact' ? "rounded-lg px-3 py-2 text-xs font-semibold bg-amber-900 text-white" : "rounded-lg px-3 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-950 dark:bg-amber-900/60 dark:border-amber-500/40 dark:text-amber-100"}>নতুন সংক্ষিপ্ত বিন্যাস</button>
              </div>
            </div>
            {previewSubView === 'dashboard' ? <TeacherDashboard currentUser={teacherPreviewUser} onNavigate={setPreviewSubView} compactLayout={previewLayout === 'compact'} /> : <RolePreviewWorkspace role="teacher" activeView={previewSubView} onNavigate={setPreviewSubView} onDashboard={() => setPreviewSubView('dashboard')} />}
          </>
        )}

        {currentView === 'student-dashboard' && currentUser && currentUser.role === 'student' && (
          <StudentDashboard
            currentUser={currentUser}
            onNavigate={handleNavigate}
            onProfileUpdated={(updatedUser) => {
              setCurrentUser(updatedUser);
            }}
          />
        )}

        {currentView === 'teacher-dashboard' && currentUser && currentUser.role === 'teacher' && (
          <TeacherDashboard currentUser={currentUser} onNavigate={handleNavigate} />
        )}

        {currentView === 'developer-console' && currentUser?.role === 'super_admin' && (
          <DeveloperDashboard currentUser={currentUser} onNavigate={handleNavigate} onPreviewStudent={() => { setPreviewLayout('compact'); setPreviewSubView('dashboard'); handleNavigate('student-preview'); }} onPreviewTeacher={() => { setPreviewLayout('compact'); setPreviewSubView('dashboard'); handleNavigate('teacher-preview'); }} />
        )}

        {currentView === 'admin-dashboard' && currentUser && (currentUser.role === 'admin' || currentUser.role === 'department_admin') && (
          <AdminDashboard
            currentUser={currentUser}
            onNavigate={handleNavigate}
            onOpenProfileEdit={() => setShowProfileModal(true)}
          />
        )}

        {currentView === 'admin-attendance' && currentUser && (currentUser.role === 'teacher' || currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <AttendanceManager currentUser={currentUser} />
        )}

        {currentView === 'admin-reports' && currentUser && (currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <AttendanceReports />
        )}

        {currentView === 'admin-students' && currentUser && (currentUser.role === 'teacher' || currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <StudentManagement />
        )}

        {currentView === 'admin-settings' && currentUser && (currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <DepartmentSettings currentUser={currentUser} />
        )}

        {currentView === 'admin-teachers' && currentUser && (currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <TeacherManagement currentUser={currentUser} />
        )}

        {currentView === 'admin-accounts' && currentUser && (currentUser.role === 'department_admin' || currentUser.role === 'super_admin') && (
          <AccountRoleManagement currentUser={currentUser} />
        )}
        </Suspense>
      </main>

      {/* Institutional Footer */}
      <Footer />

      {pendingApprovalNotice && (
        <div className="fixed inset-0 z-[70] bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="pending-approval-title" className="relative w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl p-6 text-center">
            <button type="button" onClick={() => closeOverlay(() => setPendingApprovalNotice(false))} aria-label="বন্ধ করুন" title="বন্ধ করুন" className="absolute top-3 right-3 rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-900"><X className="w-5 h-5" /></button>
            <div className="mx-auto mb-4 w-14 h-14 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h2 id="pending-approval-title" className="text-lg font-bold text-stone-900">আপনার অ্যাকাউন্টটি অনুমোদনের অপেক্ষায় রয়েছে</h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">আপনার ইমেইল যাচাই সম্পন্ন হয়েছে। বিভাগীয় প্রধান আবেদনটি গ্রহণ করলে আপনার অ্যাকাউন্ট সক্রিয় হবে। অনুমোদনের আগে পোর্টালে লগইন করা যাবে না।</p>
            <button type="button" onClick={() => closeOverlay(() => setPendingApprovalNotice(false))} className="mt-5 w-full rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white py-2.5 text-sm font-semibold">ঠিক আছে</button>
          </div>
        </div>
      )}

      {/* Modals */}
      {showLoginModal && (
        <LoginForm
          onSuccess={handleLoginSuccess}
          onClose={() => closeOverlay(() => setShowLoginModal(false))}
          onSwitchToRegister={() => {
            setShowLoginModal(false);
            setShowRegistrationChoice(true);
          }}
        />
      )}

      {showRegistrationChoice && (
        <RegistrationChoice
          onClose={() => closeOverlay(() => setShowRegistrationChoice(false))}
          onStudent={() => { setShowRegistrationChoice(false); setShowRegisterModal(true); }}
          onTeacher={() => { setShowRegistrationChoice(false); setShowTeacherRegisterModal(true); }}
        />
      )}

      {showRegisterModal && (
        <RegisterForm
          onSuccess={handleRegisterSuccess}
          onClose={() => closeOverlay(() => setShowRegisterModal(false))}
          onSwitchToLogin={() => {
            setShowRegisterModal(false);
            setShowLoginModal(true);
          }}
        />
      )}

      {showTeacherRegisterModal && (
        <TeacherRegisterForm
          onClose={() => closeOverlay(() => setShowTeacherRegisterModal(false))}
          onSwitchToLogin={() => {
            setShowTeacherRegisterModal(false);
            setShowLoginModal(true);
          }}
        />
      )}

      {showProfileModal && currentUser && (
        <ProfileEditModal
          currentUser={currentUser}
          onClose={() => closeOverlay(() => setShowProfileModal(false))}
          onUpdated={(updatedUser) => {
            setCurrentUser(updatedUser);
          }}
        />
      )}

      {showVerificationModal && currentUser && (
        <EmailVerificationModal
          currentUser={currentUser}
          onClose={() => closeOverlay(() => setShowVerificationModal(false))}
          onVerified={(updatedUser) => {
            setCurrentUser(updatedUser);
          }}
        />
      )}

      {showChangePasswordModal && currentUser && (
        <ChangePasswordModal
          currentUser={currentUser}
          isRecovery={isPasswordRecovery}
          onClose={() => closeOverlay(() => {
            setShowChangePasswordModal(false);
            setIsPasswordRecovery(false);
          })}
          onSuccess={() => setIsPasswordRecovery(false)}
        />
      )}

      {/* Vertical 3-Dot Navigation Menu Drawer */}
      <VerticalMenuDrawer
        key={themePreference}
        isOpen={showVerticalMenu}
        onClose={() => closeOverlay(() => setShowVerticalMenu(false))}
        currentView={currentView}
        onNavigate={handleNavigate}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenLogin={() => setShowLoginModal(true)}
        onOpenRegister={() => setShowRegistrationChoice(true)}
        onOpenProfileEdit={() => setShowProfileModal(true)}
        onOpenChangePassword={() => setShowChangePasswordModal(true)}
        onOpenVerification={() => setShowVerificationModal(true)}
        themePreference={themePreference}
        onThemePreferenceChange={setThemePreference}
      />
      </Suspense>
    </div>
  );
}

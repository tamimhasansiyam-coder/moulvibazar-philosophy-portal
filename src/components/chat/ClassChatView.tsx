import React, { useState, useEffect, useRef } from 'react';
import { useBackDismiss } from '../../hooks/useBackDismiss';
import {
  createChatSession,
  createTeacherDirective,
  deleteTeacherDirective,
  loadChatWorkspace,
  loadSessionMessages,
  sendClassChatMessage,
  updateClassChatMessage,
  deleteClassChatMessage,
  deleteChatSession,
  setChatSessionActive,
  subscribeChatWorkspace,
} from '../../lib/chat/repository';
import { UserProfile, TeacherDirective, TeacherChatSession, ClassChatMessage } from '../../types';
import { 
  formatChatDateTime, 
  formatBengaliDateTime,
  toBengaliNumber 
} from '../../lib/utils/bengali';
import { 
  MessageSquare, 
  Send, 
  Trash2,
  Pencil, 
  ShieldCheck, 
  AlertCircle, 
  GraduationCap, 
  CheckCircle2, 
  Plus, 
  X, 
  MessageCircle,
  BellRing,
  Lock,
  Unlock,
  Radio
} from 'lucide-react';

function getChatErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object') {
    const value = error as Record<string, unknown>;
    const parts = ['message', 'details', 'hint', 'code']
      .map((key) => value[key])
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    if (parts.length) return parts.join(' · ');
  }
  return typeof error === 'string' && error.trim() ? error : fallback;
}

interface ClassChatViewProps {
  currentUser: UserProfile | null;
  onOpenLogin: () => void;
}

export const ClassChatView: React.FC<ClassChatViewProps> = ({ currentUser, onOpenLogin }) => {
  const isTeacher = ['teacher', 'admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const isStudent = currentUser?.role === 'student';

  const [activeTab, setActiveTab] = useState<'live-sessions' | 'teacher-directives'>('live-sessions');

  // Teacher-managed discussion sessions
  const [sessions, setSessions] = useState<TeacherChatSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');

  const [showNewSessionModal, setShowNewSessionModal] = useState(false);
  const closeNewSessionModal = useBackDismiss(showNewSessionModal, () => setShowNewSessionModal(false));
  const [sessionForm, setSessionForm] = useState({
    title: '',
    topic: '',
    semester: 'সকল বর্ষ',
  });

  // Directives state
  const [directives, setDirectives] = useState<TeacherDirective[]>([]);
  const [showDirectiveModal, setShowDirectiveModal] = useState(false);
  const closeDirectiveModal = useBackDismiss(showDirectiveModal, () => setShowDirectiveModal(false));
  const [directiveForm, setDirectiveForm] = useState({
    title: '',
    body: '',
    semester: 'সকল বর্ষ',
    is_urgent: false,
  });

  // Messages in current session
  const [sessionMessages, setSessionMessages] = useState<ClassChatMessage[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageBody, setEditingMessageBody] = useState('');
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [activeMessageMenuId, setActiveMessageMenuId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const previousMessageCountRef = useRef(0);
  const previousSessionIdRef = useRef(selectedSessionId);

  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const refreshWorkspace = async () => {
    const workspace = await loadChatWorkspace();
    setSessions(workspace.sessions);
    setDirectives(workspace.directives);
    setSelectedSessionId((current) => (
      current && workspace.sessions.some((session) => session.id === current)
        ? current
        : (workspace.sessions.find((session) => session.is_active)?.id || workspace.sessions[0]?.id || '')
    ));
  };

  // Load server-backed sessions and directives; listen for cross-user updates.
  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const workspace = await loadChatWorkspace();
        if (!mounted) return;
        setSessions(workspace.sessions);
        setDirectives(workspace.directives);
        setSelectedSessionId((current) => (
          current && workspace.sessions.some((session) => session.id === current)
            ? current
            : (workspace.sessions.find((session) => session.is_active)?.id || workspace.sessions[0]?.id || '')
        ));
        if (selectedSessionId) {
          const messages = await loadSessionMessages(selectedSessionId);
          if (mounted) setSessionMessages(messages);
        }
      } catch (error) {
        if (mounted) showFeedback(getChatErrorMessage(error, 'Chat তথ্য লোড করা যায়নি।'), 'error');
      }
    };
    void refresh();
    const unsubscribe = subscribeChatWorkspace(() => { void refresh(); });
    // Keep the room current if a browser sleeps or its Realtime socket reconnects.
    const fallbackRefresh = window.setInterval(() => { void refresh(); }, 8000);
    return () => {
      mounted = false;
      window.clearInterval(fallbackRefresh);
      unsubscribe();
    };
  }, [selectedSessionId]);

  // Load messages whenever the selected session changes.
  useEffect(() => {
    let mounted = true;
    if (!selectedSessionId) {
      setSessionMessages([]);
      return () => { mounted = false; };
    }
    loadSessionMessages(selectedSessionId)
      .then((messages) => { if (mounted) setSessionMessages(messages); })
      .catch((error) => {
        if (mounted) showFeedback(getChatErrorMessage(error, 'বার্তা লোড করা যায়নি।'), 'error');
      });
    return () => { mounted = false; };
  }, [selectedSessionId]);

  useEffect(() => {
    if (activeTab !== 'live-sessions') return;

    const sessionChanged = previousSessionIdRef.current !== selectedSessionId;
    const hasNewMessages = sessionMessages.length > previousMessageCountRef.current;
    previousSessionIdRef.current = selectedSessionId;
    previousMessageCountRef.current = sessionMessages.length;

    // Keep the composer in place; only move the message pane when a session changes or new messages arrive.
    if (sessionChanged || hasNewMessages) {
      const container = messagesContainerRef.current;
      if (container) container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [sessionMessages.length, activeTab, selectedSessionId]);

  const showFeedback = (text: string, type: 'success' | 'error') => {
    setNotification({ text, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const selectedSession = sessions.find((s) => s.id === selectedSessionId);
  const canDeleteSelectedSession = Boolean(selectedSession && (currentUser?.role === 'department_admin' || currentUser?.role === 'super_admin' || (currentUser?.role === 'teacher' && selectedSession.teacher_id === currentUser.id)));

  // Create a discussion session in Supabase.
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.title.trim()) {
      showFeedback('সেশনের শিরোনাম আবশ্যক।', 'error');
      return;
    }
    try {
      const session = await createChatSession(sessionForm, currentUser!);
      await refreshWorkspace();
      setSelectedSessionId(session.id);
      closeNewSessionModal();
      setSessionForm({ title: '', topic: '', semester: 'সকল বর্ষ' });
      showFeedback('শিক্ষক-পরিচালিত নতুন আলোচনা সেশন সফলভাবে খোলা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'সেশন তৈরি করা যায়নি।'), 'error');
    }
  };

  // Open or close a session through database policies and triggers.
  const handleToggleSession = async (sessionId: string) => {
    try {
      const nextActive = !Boolean(sessions.find((session) => session.id === sessionId)?.is_active);
      await setChatSessionActive(sessionId, nextActive);
      await refreshWorkspace();
      showFeedback(nextActive ? 'আলোচনা সেশন পুনরায় সক্রিয় করা হয়েছে।' : 'আলোচনা সেশনটি বন্ধ করা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'সেশনের অবস্থা পরিবর্তন করা যায়নি।'), 'error');
    }
  };

  // Permanently delete a session and every message in it (authorized server-side).
  const handleDeleteSession = async (sessionId: string) => {
    if (!window.confirm('এই সেশন এবং এর ভেতরের সব বার্তা স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?')) return;
    try {
      await deleteChatSession(sessionId);
      setEditingMessageId(null);
      setSessionMessages([]);
      setSelectedSessionId('');
      await refreshWorkspace();
      showFeedback('সম্পূর্ণ সেশন ও সংশ্লিষ্ট সব বার্তা মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'সেশন মুছে ফেলা যায়নি।'), 'error');
    }
  };

  // Send a message; sender identity is derived by the database trigger.
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;
    if (!selectedSession) {
      showFeedback('অনুগ্রহ করে একটি আলোচনা সেশন নির্বাচন করুন।', 'error');
      return;
    }
    if (isStudent && !selectedSession.is_active) {
      showFeedback('এই সেশনটি বর্তমানে শিক্ষক কর্তৃক বন্ধ রয়েছে।', 'error');
      return;
    }
    try {
      await sendClassChatMessage(messageInput.trim(), selectedSessionId, currentUser!);
      setMessageInput('');
      setSessionMessages(await loadSessionMessages(selectedSessionId));
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'বার্তা পাঠাতে ব্যর্থ হয়েছে।'), 'error');
    }
  };

  const handleSaveMessageEdit = async (id: string) => {
    try {
      await updateClassChatMessage(id, editingMessageBody);
      setSessionMessages(await loadSessionMessages(selectedSessionId));
      setEditingMessageId(null);
      showFeedback('বার্তা সম্পাদনা করা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'বার্তা সম্পাদনা করা যায়নি।'), 'error');
    }
  };

  const handleDeleteChatMessage = async (id: string) => {
    if (!window.confirm('আপনি কি এই বার্তাটি মুছে ফেলতে চান?')) return;
    try {
      await deleteClassChatMessage(id);
      setSessionMessages(await loadSessionMessages(selectedSessionId));
      showFeedback('বার্তা মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'বার্তা মুছতে ব্যর্থ হয়েছে।'), 'error');
    }
  };

  // Publish and remove teacher directives in Supabase.
  const handleCreateDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveForm.title.trim() || !directiveForm.body.trim()) {
      showFeedback('বার্তার শিরোনাম ও বিষয়বস্তু পূরণ করুন।', 'error');
      return;
    }
    try {
      await createTeacherDirective(directiveForm, currentUser!);
      await refreshWorkspace();
      showFeedback('শিক্ষকের প্রাতিষ্ঠানিক বার্তা প্রকাশ করা হয়েছে।', 'success');
      closeDirectiveModal();
      setDirectiveForm({ title: '', body: '', semester: 'সকল বর্ষ', is_urgent: false });
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'শিক্ষকের বার্তা প্রকাশ করা যায়নি।'), 'error');
    }
  };

  const handleDeleteDirective = async (id: string) => {
    if (!window.confirm('আপনি কি এই বার্তাটি মুছে ফেলতে চান?')) return;
    try {
      await deleteTeacherDirective(id);
      await refreshWorkspace();
      showFeedback('বার্তাটি মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      showFeedback(getChatErrorMessage(error, 'বার্তাটি মুছতে ব্যর্থ হয়েছে।'), 'error');
    }
  };

  if (!currentUser) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 flex items-center justify-center shadow-xs">
          <MessageSquare className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold font-serif-bn text-stone-900 dark:text-stone-100">
          দর্শন বিভাগের অ্যাকাডেমিক বার্তা ও লাইভ প্রশ্নোত্তর ব্যবস্থা
        </h2>
        <p className="text-stone-600 dark:text-stone-300 dark:text-stone-600 text-xs max-w-md mx-auto leading-relaxed">
          শিক্ষক-পরিচালিত সক্রিয় লাইভ আলোচনা সেশন এবং শিক্ষকের প্রাতিষ্ঠানিক দিকনির্দেশনায় যুক্ত হতে অনুগ্রহ করে অ্যাকাউন্টে প্রবেশ করুন।
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="py-2.5 px-6 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold shadow-md transition-colors cursor-pointer"
        >
          লগইন করুন
        </button>
      </div>
    );
  }

  // Determine if messaging input is allowed to be rendered
  // Students only see input when teacher has enabled the live chat session (selectedSession.is_active === true)
  const isLiveChatActive = Boolean(selectedSession?.is_active);
  const canStudentSend = isStudent && isLiveChatActive;
  const canTeacherSend = isTeacher && Boolean(selectedSession);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col items-stretch gap-4 border-b border-stone-200 dark:border-stone-700 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-emerald-800 dark:text-emerald-300" />
            <span>অ্যাকাডেমিক বার্তা ও শিক্ষক-পরিচালিত লাইভ সেশন</span>
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 dark:text-stone-500 mt-1">
            মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ · শিক্ষক কর্তৃক সার্বিক সেশন পরিচালনা ও অ্যাকাডেমিক যোগাযোগ
          </p>
        </div>

        {/* Teacher Authority Actions */}
        {isTeacher && (
          <div className="grid w-full grid-cols-2 items-stretch gap-2">
            <button
              type="button"
              onClick={() => setShowNewSessionModal(true)}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-gradient-to-r from-emerald-800 to-emerald-700 px-3 py-2.5 text-center text-xs sm:text-sm font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:from-emerald-900 hover:to-emerald-800 dark:border-emerald-600 dark:from-emerald-700 dark:to-emerald-800"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন আলোচনা সেশন খুলুন</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDirectiveModal(true)}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2.5 text-center text-xs sm:text-sm font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-stone-900 dark:border-stone-600 dark:bg-stone-700 dark:hover:bg-stone-600"
            >
              <BellRing className="w-4 h-4 text-emerald-300" />
              <span>শিক্ষকের নির্দেশনা দিন</span>
            </button>
          </div>
        )}
      </div>

      {notification && (
        <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 shadow-2xs ${
          notification.type === 'success' ? 'bg-emerald-50 text-emerald-900 dark:text-emerald-100 border border-emerald-200' : 'bg-rose-50 text-rose-900 border border-rose-200'
        }`}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
          <span>{notification.text}</span>
        </div>
      )}

      {/* 2 Main Official Tabs - Free-form messaging outside sessions is removed */}
      <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-700 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('live-sessions')}
          className={`py-2 px-4 text-xs font-bold rounded-t-xl transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
            activeTab === 'live-sessions'
              ? 'border-emerald-800 text-emerald-900 dark:text-emerald-100 bg-emerald-50/60 dark:bg-emerald-950/40'
              : 'border-transparent text-stone-600 dark:text-stone-300 dark:text-stone-600 hover:text-stone-900 dark:text-stone-100'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
          <span>লাইভ আলোচনা ও প্রশ্নোত্তর সেশন ({toBengaliNumber(sessions.length)})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('teacher-directives')}
          className={`py-2 px-4 text-xs font-bold rounded-t-xl transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
            activeTab === 'teacher-directives'
              ? 'border-emerald-800 text-emerald-900 dark:text-emerald-100 bg-emerald-50/60 dark:bg-emerald-950/40'
              : 'border-transparent text-stone-600 dark:text-stone-300 dark:text-stone-600 hover:text-stone-900 dark:text-stone-100'
          }`}
        >
          <BellRing className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
          <span>শিক্ষকের প্রাতিষ্ঠানিক দিকনির্দেশনা ও নোটিশ ({toBengaliNumber(directives.length)})</span>
        </button>
      </div>

      {/* TAB 1: Live Chat & Discussion Sessions (Teacher-Managed) */}
      {activeTab === 'live-sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-6">
          {/* Left Column: Teacher-Managed Sessions List (4 cols) */}
          <div className="lg:col-span-4 space-y-3">
            <div className="p-3 bg-stone-100 rounded-xl text-xs text-stone-700 flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-300" />
                <span>আলোচনা সেশনসমূহ</span>
              </span>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => setShowNewSessionModal(true)}
                  className="text-emerald-800 dark:text-emerald-300 hover:underline text-[11px] font-bold cursor-pointer"
                >
                  + সেশন খুলুন
                </button>
              )}
            </div>

            {sessions.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 dark:text-stone-500 text-xs">
                বর্তমানে কোনো সেশন তৈরি করা নেই।
              </div>
            ) : (
              <div className="space-y-2">
                {sessions.map((sess) => {
                  const isSelected = sess.id === selectedSessionId;
                  return (
                    <div
                      key={sess.id}
                      onClick={() => setSelectedSessionId(sess.id)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer text-left space-y-1.5 ${
                        isSelected
                          ? 'bg-emerald-50/70 border-emerald-400 shadow-2xs ring-1 ring-emerald-300'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-stone-800 truncate">
                          {sess.semester}
                        </span>
                        {sess.is_active ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                            লাইভ সক্রিয়
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-stone-500 dark:text-stone-400 dark:text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full text-[10px] font-medium border border-stone-200 dark:border-stone-700 shrink-0">
                            <Lock className="w-2.5 h-2.5" /> সেশন বন্ধ
                          </span>
                        )}
                      </div>

                      <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                        {sess.title}
                      </h4>

                      {sess.topic && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 dark:text-stone-500 line-clamp-1">
                          {sess.topic}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-stone-400 dark:text-stone-500 pt-1 border-t border-stone-100">
                        <span>পরিচালক: {sess.teacher_name}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Chat Room inside Selected Session (8 cols) */}
          <div className="lg:col-span-8 min-w-0 min-h-0 self-start">
            {selectedSession ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xs overflow-hidden flex flex-col h-[70dvh] max-h-[70dvh] min-h-0 min-w-0 contain-layout">
                {/* Session Title Header */}
                <div className="shrink-0 p-4 bg-stone-100/80 border-b border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 font-serif-bn">
                        {selectedSession.title}
                      </h3>
                      {selectedSession.is_active ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 bg-emerald-100 px-2.5 py-0.5 rounded text-[10px] font-bold border border-emerald-300">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                          লাইভ চ্যাট সেশন চালু
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[10px] font-semibold border border-rose-200">
                          <Lock className="w-3 h-3" /> শিক্ষক কর্তৃক সেশন বন্ধ
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 dark:text-stone-500">
                      পরিচালক: <span className="font-semibold text-stone-700">{selectedSession.teacher_name} (বিভাগীয় প্রধান / কোর্স শিক্ষক)</span> · {selectedSession.semester}
                    </p>
                  </div>

                  {/* Teacher Control: Enable / Disable / Delete Session */}
                  {isTeacher && (
                    <div className="flex flex-wrap items-center gap-2">
                      {canDeleteSelectedSession && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteSession(selectedSession.id)}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white dark:bg-stone-900 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          title="এই সেশন ও এর সব বার্তা স্থায়ীভাবে মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>সম্পূর্ণ সেশন মুছুন</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleSession(selectedSession.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs ${
                          selectedSession.is_active
                            ? 'bg-rose-100 text-rose-900 hover:bg-rose-200 border border-rose-300'
                            : 'bg-emerald-800 text-white hover:bg-emerald-900'
                        }`}
                        title={selectedSession.is_active ? 'শিক্ষার্থীদের বার্তা দেওয়া বন্ধ করুন' : 'শিক্ষার্থীদের বার্তা দেওয়া সক্রিয় করুন'}
                      >
                        {selectedSession.is_active ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-rose-700" />
                            <span>লাইভ চ্যাট সেশন বন্ধ করুন</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-emerald-200" />
                            <span>লাইভ চ্যাট সেশন চালু করুন</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Messages Container */}
                <div ref={messagesContainerRef} className="flex-1 min-h-0 min-w-0 p-4 overflow-y-auto overscroll-contain [overflow-anchor:none] space-y-3 bg-stone-50/50 dark:bg-stone-800/50">
                  {sessionMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-stone-500 dark:text-stone-400 dark:text-stone-500 space-y-2">
                      <MessageSquare className="w-8 h-8 text-stone-300 dark:text-stone-600" />
                      <p className="text-xs font-medium">এই সেশনে এখনো কোনো বার্তা প্রকাশ করা হয়নি।</p>
                      <p className="text-[11px] text-stone-400 dark:text-stone-500">
                        {selectedSession.is_active
                          ? 'লাইভ সেশন সক্রিয় রয়েছে। শিক্ষক ও শিক্ষার্থীরা এখানে আলোচনা করতে পারেন।'
                          : 'সেশনটি বর্তমানে বন্ধ রাখা হয়েছে।'}
                      </p>
                    </div>
                  ) : (
                    sessionMessages.map((msg) => {
                      const isMe = String(msg.author_id || '').toLowerCase() === String(currentUser.id || '').toLowerCase();
                      const isMsgTeacher = msg.author_role === 'admin';

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} space-y-1`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] text-stone-500 dark:text-stone-400 dark:text-stone-500 px-1">
                            <span className="font-semibold text-stone-800">{isMe ? 'আপনি' : msg.author_name}</span>
                            {isMsgTeacher && (
                              <span className="text-emerald-800 dark:text-emerald-300 font-bold bg-emerald-100/80 px-1.5 py-0.5 rounded text-[10px] flex items-center gap-0.5">
                                <ShieldCheck className="w-2.5 h-2.5" /> শিক্ষক
                              </span>
                            )}
                            {!isMsgTeacher && (
                              <span className="text-stone-500 dark:text-stone-400 dark:text-stone-500 font-medium bg-stone-100 px-1 py-0.5 rounded text-[10px] flex items-center gap-0.5">
                                <GraduationCap className="w-2.5 h-2.5" /> শিক্ষার্থী
                              </span>
                            )}
                            <span>·</span>
                            <span>{formatChatDateTime(msg.created_at)}</span>
                          </div>

                          <div
                            onTouchStart={() => {
                              if (!isMe) return;
                              longPressTimerRef.current = window.setTimeout(() => setActiveMessageMenuId(msg.id), 450);
                            }}
                            onTouchEnd={() => {
                              if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }}
                            onTouchMove={() => {
                              if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }}
                            onTouchCancel={() => {
                              if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }}
                            onContextMenu={(event) => {
                              if (!isMe) return;
                              event.preventDefault();
                              setActiveMessageMenuId(msg.id);
                            }}
                            className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed select-text ${isMe ? 'bg-emerald-800 text-white rounded-br-xs shadow-2xs cursor-pointer' : isMsgTeacher ? 'bg-emerald-50/90 border border-emerald-200 text-stone-900 dark:text-stone-100 rounded-bl-xs shadow-2xs' : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-800 rounded-bl-xs shadow-2xs'}`}
                          >
                            {editingMessageId === msg.id ? (
                              <div className="space-y-2">
                                <textarea value={editingMessageBody} onChange={(e) => setEditingMessageBody(e.target.value)} maxLength={1000} rows={3} className="w-full rounded-lg p-2 text-stone-900 dark:text-stone-100" />
                                <div className="flex gap-2">
                                  <button type="button" onClick={() => void handleSaveMessageEdit(msg.id)} className="px-2 py-1 rounded bg-white dark:bg-stone-900 text-emerald-900 dark:text-emerald-100 font-semibold">সংরক্ষণ</button>
                                  <button type="button" onClick={() => setEditingMessageId(null)} className="px-2 py-1 rounded bg-white dark:bg-stone-900/20 text-current">বাতিল</button>
                                </div>
                              </div>
                            ) : <><p className="whitespace-pre-line">{msg.body}</p>{msg.edited_at && <span className="block mt-1 text-[10px] opacity-70">সম্পাদিত</span>}</>}
                          </div>
                          {isMe && editingMessageId !== msg.id && activeMessageMenuId === msg.id && (
                            <div className="flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-1 shadow-md">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessageId(msg.id);
                                  setEditingMessageBody(msg.body);
                                  setActiveMessageMenuId(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50"
                              >
                                <Pencil className="h-3 w-3" /> সম্পাদনা
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMessageMenuId(null);
                                  void handleDeleteChatMessage(msg.id);
                                }}
                                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3 w-3" /> মুছুন
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveMessageMenuId(null)}
                                aria-label="মেনু বন্ধ করুন"
                                className="rounded-md p-1.5 text-stone-400 dark:text-stone-500 hover:bg-stone-100"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Controlled Input Section */}
                {/* Rule: Students do NOT get any input field by default. Input only appears when teacher enables 'live chat session' */}
                {canStudentSend || canTeacherSend ? (
                  <div className="shrink-0 border-t border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900">
                    {/* Live banner when active */}
                    {isLiveChatActive && (
                      <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-100">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                          <span>লাইভ চ্যাট সেশন চালু রয়েছে। আপনার অ্যাকাডেমিক বক্তব্য বা প্রশ্ন লিখুন:</span>
                        </span>
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                          {selectedSession.semester}
                        </span>
                      </div>
                    )}

                    <form onSubmit={handleSendMessage} className="p-3 flex items-center gap-2">
                      <input
                        type="text"
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        placeholder={
                          isTeacher
                            ? (isLiveChatActive 
                                ? 'শিক্ষক হিসেবে লাইভ সেশনে দিকনির্দেশনা বা উত্তর লিখুন...' 
                                : 'সেশন বন্ধ অবস্থায় শিক্ষকের প্রাতিষ্ঠানিক বার্তা লিখুন...')
                            : 'সক্রিয় লাইভ সেশনে আপনার প্রশ্ন বা অ্যাকাডেমিক মতামত লিখুন...'
                        }
                        className="flex-1 px-3.5 py-2 text-xs border border-stone-300 rounded-xl bg-white dark:bg-stone-900 focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
                      />
                      <button
                        type="submit"
                        disabled={!messageInput.trim()}
                        className="py-2 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-40 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>পাঠান</span>
                      </button>
                    </form>
                  </div>
                ) : (
                  /* Student view when Live Chat Session is disabled - NO input field rendered */
                  <div className="p-4 bg-amber-50/80 border-t border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                      <p className="leading-relaxed">
                        <strong className="font-semibold">লাইভ চ্যাট সেশন বন্ধ:</strong> বর্তমানে এই আলোচনা সেশনটি শিক্ষক কর্তৃক নিষ্ক্রিয় রয়েছে। শিক্ষক 'লাইভ চ্যাট সেশন' চালু করলেই শিক্ষার্থীরা এখানে প্রশ্ন বা বার্তা পাঠাতে পারবেন।
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-200 shrink-0">
                      সেশন নিষ্ক্রিয়
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 dark:text-stone-500 text-xs">
                অনুগ্রহ করে বামদিকের তালিকা থেকে একটি সেশন নির্বাচন করুন।
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Teacher Institutional Directives */}
      {activeTab === 'teacher-directives' && (
        <div className="space-y-4">
          <div className="p-3 bg-stone-100 rounded-xl text-xs text-stone-700 flex items-center justify-between">
            <span>
              বিভাগীয় প্রধান ও কোর্স শিক্ষক কর্তৃক শিক্ষার্থীদের জন্য প্রাতিষ্ঠানিক নির্দেশনামূলক বার্তা
            </span>
            {isTeacher && (
              <button
                type="button"
                onClick={() => setShowDirectiveModal(true)}
                className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                + নতুন বার্তা প্রকাশ করুন
              </button>
            )}
          </div>

          {directives.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 dark:text-stone-500 text-xs">
              এখনো কোনো শিক্ষকের বার্তা প্রদান করা হয়নি।
            </div>
          ) : (
            <div className="space-y-3.5">
              {directives.map((dir) => (
                <div
                  key={dir.id}
                  className={`p-5 rounded-2xl border transition-all space-y-2.5 ${
                    dir.is_urgent
                      ? 'bg-amber-50/40 border-amber-300 shadow-2xs'
                      : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-900 dark:text-emerald-100 bg-emerald-100 px-2.5 py-0.5 rounded text-[11px] border border-emerald-200">
                        <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                        <span>{dir.teacher_name} ({dir.teacher_role})</span>
                      </span>
                      {dir.is_urgent && (
                        <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[10px] border border-rose-200">
                          জরুরি নির্দেশনা
                        </span>
                      )}
                      <span className="text-stone-400 dark:text-stone-500 text-[11px]">
                        {formatBengaliDateTime(dir.created_at)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] bg-stone-100 text-stone-600 dark:text-stone-300 dark:text-stone-600 px-2 py-0.5 rounded font-medium">
                        {dir.semester}
                      </span>
                      {isTeacher && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDirective(dir.id)}
                          className="p-1 text-stone-400 dark:text-stone-500 hover:text-rose-600 transition-colors"
                          title="বার্তা মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 leading-snug">
                    {dir.title}
                  </h3>

                  <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-line">
                    {dir.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal: Teacher opens new discussion session */}
      {showNewSessionModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl max-w-lg w-full p-4 sm:p-6 border border-stone-200 dark:border-stone-700 my-2 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <h3 className="font-bold font-serif-bn text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-800 dark:text-emerald-300" />
                <span>নতুন শিক্ষক-পরিচালিত আলোচনা সেশন খুলুন</span>
              </h3>
              <button
                type="button"
                onClick={() => closeNewSessionModal()}
                aria-label="বন্ধ করুন" title="বন্ধ করুন"
                className="text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:text-stone-300 dark:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSession} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  সেশনের শিরোনাম <span className="text-rose-600">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={sessionForm.title}
                  onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
                  placeholder="যেমন: ফিল-২০১ পাশ্চাত্য দর্শন প্রশ্নোত্তর সেশন"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  নির্দিষ্ট বর্ষ:
                </label>
                <select
                  value={sessionForm.semester}
                  onChange={(e) => setSessionForm({ ...sessionForm, semester: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white dark:bg-stone-900"
                >
                  <option value="সকল বর্ষ">সকল বর্ষ</option>
                  <option value="১ম বর্ষ">১ম বর্ষ</option>
                  <option value="২য় বর্ষ">২য় বর্ষ</option>
                  <option value="৩য় বর্ষ">৩য় বর্ষ</option>
                  <option value="৪র্থ বর্ষ">৪র্থ বর্ষ</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  সেশনের বিষয় বা উদ্দেশ্য:
                </label>
                <textarea
                  rows={3}
                  value={sessionForm.topic}
                  onChange={(e) => setSessionForm({ ...sessionForm, topic: e.target.value })}
                  placeholder="আলোচনার মূল বিষয় ও শিক্ষার্থীদের জন্য পরামর্শ..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => closeNewSessionModal()}
                  className="px-3 py-1.5 border border-stone-300 rounded-md text-stone-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md font-semibold cursor-pointer shadow-xs"
                >
                  সেশন চালু করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Teacher sends directive */}
      {showDirectiveModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl max-w-lg w-full p-4 sm:p-6 border border-stone-200 dark:border-stone-700 my-2 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <h3 className="font-bold font-serif-bn text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-800 dark:text-emerald-300" />
                <span>শিক্ষকের প্রাতিষ্ঠানিক নির্দেশনা প্রদান</span>
              </h3>
              <button
                type="button"
                onClick={() => closeDirectiveModal()}
                aria-label="বন্ধ করুন" title="বন্ধ করুন"
                className="text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:text-stone-300 dark:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDirective} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  বার্তার শিরোনাম <span className="text-rose-600">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={directiveForm.title}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, title: e.target.value })}
                  placeholder="যেমন: ২য় বর্ষের অ্যাসাইনমেন্ট সংক্রান্ত বিশেষ নির্দেশনা"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  নির্দিষ্ট বর্ষ:
                </label>
                <select
                  value={directiveForm.semester}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, semester: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white dark:bg-stone-900"
                >
                  <option value="সকল বর্ষ">সকল বর্ষ (সকলের জন্য)</option>
                  <option value="১ম বর্ষ">১ম বর্ষ</option>
                  <option value="২য় বর্ষ">২য় বর্ষ</option>
                  <option value="৩য় বর্ষ">৩য় বর্ষ</option>
                  <option value="৪র্থ বর্ষ">৪র্থ বর্ষ</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  বার্তার বিষয়বস্তু <span className="text-rose-600">*</span>:
                </label>
                <textarea
                  rows={4}
                  required
                  value={directiveForm.body}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, body: e.target.value })}
                  placeholder="শিক্ষার্থীদের প্রতি আপনার অ্যাকাডেমিক নির্দেশনা বিস্তারিত লিখুন..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg leading-relaxed"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={directiveForm.is_urgent}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, is_urgent: e.target.checked })}
                  className="text-emerald-800 dark:text-emerald-300 rounded"
                />
                <span className="font-semibold text-stone-800">
                  জরুরি নোটিফিকেশন হিসেবে হাইলাইট করুন
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => closeDirectiveModal()}
                  className="px-3 py-1.5 border border-stone-300 rounded-md text-stone-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md font-semibold cursor-pointer shadow-xs"
                >
                  বার্তা প্রেরণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
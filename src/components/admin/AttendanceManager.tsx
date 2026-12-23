import React, { useEffect, useState } from 'react';
import { loadAttendanceWorkspace, loadAttendanceSessionPage, loadAttendanceSessionRecords, loadAttendanceAuditEvents, saveAttendanceSession, deleteAttendanceSession, AttendanceAuditEvent } from '../../lib/attendance/repository';
import { supabase } from '../../lib/supabase/client';
import { AttendanceStatus, UserProfile } from '../../types';
import { CourseOfferingSelect } from '../shared/CourseOfferingSelect';
import { AcademicSessionOption, CourseOffering } from '../../lib/academic/offerings';
import { 
  toBengaliNumber, 
  formatBengaliDate, 
  getAttendanceStatusLabel, 
  getLateCreditRuleLabel,
} from '../../lib/utils/bengali';
import { 
  CheckCircle2, 
  Clock, 
  XCircle, 
  Users, 
  Calendar, 
  Save, 
  AlertCircle, 
  Check, 
  Plus, 
  Edit3, 
  Trash2, 
  Search,
  ClipboardList
} from 'lucide-react';

type AttendanceStudent = Pick<UserProfile, 'id' | 'full_name' | 'roll_number' | 'reg_number' | 'session' | 'semester'>;

interface AttendanceManagerProps {
  currentUser: UserProfile;
}

export const AttendanceManager: React.FC<AttendanceManagerProps> = ({ currentUser }) => {
  const [settings, setSettings] = useState({
    id: '', late_credit_weight: 0.5, min_attendance_threshold: 75,
    department_name: 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
    head_of_department: 'বিভাগীয় প্রধান', contact_email: '', contact_phone: '', updated_at: new Date().toISOString(),
  });
  const [courses, setCourses] = useState<import('../../types').Course[]>([]);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [academicSessions, setAcademicSessions] = useState<AcademicSessionOption[]>([]);
  const [selectedOfferingSession, setSelectedOfferingSession] = useState('');
  const [selectedOfferingYear, setSelectedOfferingYear] = useState('');
  const [sessions, setSessions] = useState<import('../../types').AttendanceSession[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<import('../../types').AttendanceRecord[]>([]);
  const [sessionSummaries, setSessionSummaries] = useState<import('../../lib/attendance/repository').AttendanceSessionSummary[]>([]);
  const [auditEvents, setAuditEvents] = useState<AttendanceAuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditSchemaUnavailable, setAuditSchemaUnavailable] = useState(false);
  const [totalSessionCount, setTotalSessionCount] = useState(0);
  const [isLoadingMoreSessions, setIsLoadingMoreSessions] = useState(false);
  const [attendanceDataLoading, setAttendanceDataLoading] = useState(true);
  const [attendanceDataError, setAttendanceDataError] = useState('');
  const [allStudents, setAllStudents] = useState<AttendanceStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsLoadError, setStudentsLoadError] = useState('');
  useEffect(() => {
    let cancelled = false;
    loadAttendanceWorkspace().then((workspace) => {
      if (cancelled) return;
      setCourses(workspace.courses);
      setOfferings(workspace.offerings);
      setAcademicSessions(workspace.academicSessions);
      setSettings(workspace.settings);
      setSessions(workspace.sessions);
      setAttendanceRecords([]);
      setSessionSummaries(workspace.sessionSummaries);
      setTotalSessionCount(workspace.totalSessionCount);
      setAttendanceDataLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setAttendanceDataError(error instanceof Error ? error.message : 'হাজিরার তথ্য লোড করা যায়নি।');
      setAttendanceDataLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadActiveStudents = async () => {
      if (!supabase) {
        setStudentsLoadError('শিক্ষার্থী তালিকার সার্ভার সংযোগ পাওয়া যায়নি।');
        setStudentsLoading(false);
        return;
      }

      const rows: any[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.rpc('get_attendance_student_roster', {
          p_limit: pageSize,
          p_offset: offset,
        });

        if (cancelled) return;
        if (error) {
          setStudentsLoadError('অনুমোদিত শিক্ষার্থীদের তালিকা লোড হয়নি: ' + error.message);
          setStudentsLoading(false);
          return;
        }

        const pageRows = data || [];
        rows.push(...pageRows);
        if (pageRows.length < pageSize) break;
      }

      if (cancelled) return;
      const activeStudents: AttendanceStudent[] = rows.map((row: any) => ({
        id: String(row.id),
        full_name: String(row.full_name || ''),
        roll_number: row.roll_number ? String(row.roll_number) : undefined,
        reg_number: row.reg_number ? String(row.reg_number) : undefined,
        session: row.session ? String(row.session) : undefined,
        semester: row.semester ? String(row.semester) : undefined,
      }));

      setAllStudents(activeStudents);
      setAttendanceMap((previous) => {
        const next: Record<string, { status: AttendanceStatus | 'unmarked'; note: string }> = {};
        activeStudents.forEach((student) => {
          next[student.id] = previous[student.id] || { status: 'unmarked', note: '' };
        });
        return next;
      });
      setStudentsLoading(false);
    };

    void loadActiveStudents();
    return () => { cancelled = true; };
  }, []);

  // Mode: 'new' | 'edit' | 'list'
  const [mode, setMode] = useState<'list' | 'create' | 'audit'>('create');
  const canManageHistoricalAttendance = ['department_admin', 'super_admin'].includes(currentUser.role);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);

  // Form states
  const [classDate, setClassDate] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [startTime, setStartTime] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Attendance states for each student
  const [attendanceMap, setAttendanceMap] = useState<Record<string, { status: AttendanceStatus | 'unmarked'; note: string }>>(() => {
    const map: Record<string, { status: AttendanceStatus | 'unmarked'; note: string }> = {};
    allStudents.forEach((s) => {
      map[s.id] = { status: 'unmarked', note: '' };
    });
    return map;
  });

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Match attendance roster by both National University year and the selected course's admission session.
  const selectedOffering = offerings.find((offering) => offering.id === selectedOfferingId);
  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const yearLabels = ['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'];
  const semesterStudents = allStudents.filter((student) =>
    Boolean(selectedOffering) &&
    student.session === selectedOffering?.session.session_name &&
    student.semester === yearLabels[(selectedOffering?.year || 1) - 1]
  );
  const eligibleStudents = semesterStudents.filter((student) =>
    !searchQuery.trim() ||
    student.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    Boolean(student.roll_number && student.roll_number.includes(searchQuery))
  );

  // Bulk action: Mark All Present
  const handleMarkAllPresent = () => {
    if (!selectedOffering || semesterStudents.length === 0 || studentsLoading || studentsLoadError) return;
    setAttendanceMap((prev) => {
      const updated = { ...prev };
      semesterStudents.forEach((s) => {
        updated[s.id] = { status: 'present', note: '' };
      });
      return updated;
    });
    setMessage({ text: `নির্বাচিত বর্ষের ${toBengaliNumber(semesterStudents.length)} জন শিক্ষার্থীকে উপস্থিত হিসেবে চিহ্নিত করা হয়েছে। সংরক্ষণের আগে তালিকাটি যাচাই করুন।`, type: 'success' });
  };

  // Toggle single student status
  const handleSetStatus = (studentId: string, status: AttendanceStatus) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: {
        status,
        note: prev[studentId]?.note || '',
      },
    }));
  };

  const handleSetNote = (studentId: string, note: string) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || 'unmarked',
        note,
      },
    }));
  };

  // Handle course change
  const handleOfferingChange = (offeringId: string) => {
    setSelectedOfferingId(offeringId);
    const offering = offerings.find((item) => item.id === offeringId);
    setSelectedCourseId(offering?.course_id || '');
    setCourseTitle(offering?.course.title || '');
    setSelectedSemester(offering ? yearLabels[offering.year - 1] : '');
    // A different academic offering changes the eligible roster. Never carry
    // attendance marks from the previous roster into a different course/year.
    setAttendanceMap((previous) => {
      const next = { ...previous };
      allStudents.forEach((student) => { next[student.id] = { status: 'unmarked', note: '' }; });
      return next;
    });
  };

  // Start editing past session
  const handleEditPastSession = async (sessionId: string) => {
    const sess = sessions.find((item) => item.id === sessionId);
    if (!sess) return;

    let records: import('../../types').AttendanceRecord[];
    try {
      setAttendanceDataLoading(true);
      records = await loadAttendanceSessionRecords(sessionId);
      setAttendanceRecords(records);
    } catch (error: unknown) {
      setMessage({ text: error instanceof Error ? error.message : 'এই ক্লাসের হাজিরা রেকর্ড লোড করা যায়নি।', type: 'error' });
      setAttendanceDataLoading(false);
      return;
    } finally {
      setAttendanceDataLoading(false);
    }

    setEditingSessionId(sessionId);
    setClassDate(sess.class_date);
    setSelectedCourseId(sess.course_id);
    setSelectedOfferingId(sess.course_offering_id || '');
    setCourseTitle(sess.course_title);
    setSelectedSemester(sess.course_offering_id ? sess.semester : '');
    const existingOffering = offerings.find((item) => item.id === sess.course_offering_id);
    setSelectedOfferingSession(existingOffering?.academic_session_id || '');
    setSelectedOfferingYear(existingOffering ? String(existingOffering.year) : '');
    if (!sess.course_offering_id) {
      setMessage({ text: 'এটি পুরোনো রেকর্ড। সম্পাদনার আগে সঠিক কোর্স, সেশন ও বর্ষের Offering হাতে নির্বাচন করুন; সংরক্ষণের সময় সার্ভার শিক্ষার্থীদের সেশন-বর্ষ মিলিয়ে যাচাই করবে।', type: 'error' });
    }
    setStartTime(sess.start_time);

    const map: Record<string, { status: AttendanceStatus | 'unmarked'; note: string }> = {};
    // initialize all students
    allStudents.forEach((s) => {
      map[s.id] = { status: 'unmarked', note: '' };
    });
    // apply recorded statuses
    records.forEach((r) => {
      map[r.student_id] = { status: r.status, note: r.note || '' };
    });

    setAttendanceMap(map);
    setMode('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Save attendance session
  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !selectedOfferingId || !selectedOffering) {
      setMessage({ text: 'দয়া করে সেশন ও বর্ষসহ কোর্স অফারিং নির্বাচন করুন।', type: 'error' });
      return;
    }
    if (!courseTitle.trim()) {
      setMessage({ text: 'দয়া করে কোর্সের নাম লিখুন।', type: 'error' });
      return;
    }
    if (!selectedSemester.trim()) {
      setMessage({ text: 'দয়া করে বর্ষ নির্বাচন করুন।', type: 'error' });
      return;
    }

    const crs = courses.find((c) => c.id === selectedCourseId);
    if (!crs) {
      setMessage({ text: 'নির্বাচিত কোর্সটি সার্ভারে পাওয়া যায়নি।', type: 'error' });
      return;
    }

    const unmarkedStudents = semesterStudents.filter((student) =>
      !attendanceMap[student.id] || attendanceMap[student.id].status === 'unmarked'
    );
    if (unmarkedStudents.length > 0) {
      setMessage({ text: `এখনো ${toBengaliNumber(unmarkedStudents.length)} জন শিক্ষার্থীর উপস্থিতি নির্ধারণ করা হয়নি। সবাইকে উপস্থিত/দেরি/অনুপস্থিত হিসেবে চিহ্নিত করুন অথবা “সকলকে উপস্থিত করুন” চাপুন।`, type: 'error' });
      return;
    }

    const recordsToSave = semesterStudents.map((s) => ({
      studentId: s.id,
      status: attendanceMap[s.id].status as AttendanceStatus,
      note: attendanceMap[s.id]?.note || '',
    }));

    if (recordsToSave.length === 0) {
      setMessage({ text: 'এই বর্ষে কোনো যোগ্য শিক্ষার্থী পাওয়া যায়নি।', type: 'error' });
      return;
    }

    setIsSaving(true);
    setMessage(null);
    try {
      await saveAttendanceSession({
        id: editingSessionId || undefined,
        classDate,
        courseId: selectedCourseId,
        courseTitle: courseTitle.trim(),
        semester: selectedSemester.trim(),
        startTime,
        records: recordsToSave,
        courseOfferingId: selectedOfferingId,
      });
      const workspace = await loadAttendanceWorkspace();
      setSessions(workspace.sessions);
      setAttendanceRecords([]);
      setSessionSummaries(workspace.sessionSummaries);
      setTotalSessionCount(workspace.totalSessionCount);
      setMessage({ text: editingSessionId ? 'হাজিরা সফলভাবে হালনাগাদ করা হয়েছে।' : 'হাজিরা সফলভাবে সংরক্ষণ করা হয়েছে।', type: 'success' });
      setEditingSessionId(null);
      setTimeout(() => {
        setMessage(null);
        setMode('list');
      }, 1200);
    } catch (error: unknown) {
      setMessage({ text: error instanceof Error ? error.message : 'হাজিরা সংরক্ষণ করা যায়নি।', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!confirm('আপনি কি নিশ্চিত যে এই ক্লাসের সম্পূর্ণ হাজিরা রেকর্ড মুছে ফেলতে চান?')) return;
    try {
      await deleteAttendanceSession(sessionId);
      const workspace = await loadAttendanceWorkspace();
      setSessions(workspace.sessions);
      setAttendanceRecords([]);
      setSessionSummaries(workspace.sessionSummaries);
      setTotalSessionCount(workspace.totalSessionCount);
      setMessage({ text: 'হাজিরা সেশন সফলভাবে মুছে ফেলা হয়েছে।', type: 'success' });
      setTimeout(() => setMessage(null), 2000);
    } catch (error: unknown) {
      setMessage({ text: error instanceof Error ? error.message : 'হাজিরা সেশন মুছে ফেলা যায়নি।', type: 'error' });
    }
  };

  const handleLoadAuditEvents = async (loadMore = false) => {
    if (!canManageHistoricalAttendance || auditLoading) return;
    setAuditLoading(true);
    setAuditError('');
    setAuditSchemaUnavailable(false);
    try {
      const offset = loadMore ? auditEvents.length : 0;
      const page = await loadAttendanceAuditEvents(offset, 100);
      setAuditEvents((previous) => loadMore ? [...previous, ...page] : page);
      setAuditHasMore(page.length === 100);
    } catch (error: unknown) {
      const errorRecord = error && typeof error === 'object'
        ? error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown; status?: unknown; statusCode?: unknown; cause?: unknown }
        : {};
      const causeRecord = errorRecord.cause && typeof errorRecord.cause === 'object'
        ? errorRecord.cause as { message?: unknown; code?: unknown; details?: unknown; status?: unknown; statusCode?: unknown }
        : {};
      const detail = [errorRecord.message, errorRecord.details, errorRecord.hint, causeRecord.message, causeRecord.details]
        .filter((value): value is string => typeof value === 'string')
        .join(' ');
      const errorCode = String(errorRecord.code ?? causeRecord.code ?? '');
      const httpStatus = String(errorRecord.status ?? errorRecord.statusCode ?? causeRecord.status ?? causeRecord.statusCode ?? '');
      const normalizedDetail = detail.toLowerCase();
      const referencesAuditTable = normalizedDetail.includes('attendance_audit_events');
      const describesMissingTable = /does not exist|could not find|not found|schema cache|unknown relation|missing relation/.test(normalizedDetail);
      const schemaUnavailable = ['42P01', 'PGRST205', '404'].includes(errorCode) ||
        (httpStatus === '404' && referencesAuditTable) ||
        (referencesAuditTable && describesMissingTable);
      setAuditSchemaUnavailable(schemaUnavailable);
      setAuditError(schemaUnavailable
        ? 'অডিট লগের প্রয়োজনীয় ডেটাবেস কাঠামো এখনো তৈরি হয়নি। Production Database-এ attendance_audit_events টেবিল নেই; তাই কার্যসম্পাদনকারী ও আগের/পরের পরিবর্তনের তথ্য দেখানো যাচ্ছে না। অনুমোদিত migration ও RLS যাচাই না হওয়া পর্যন্ত এই লগ বন্ধ রাখা হয়েছে।'
        : (detail || 'অডিট লগ লোড করা যায়নি।'));
    } finally {
      setAuditLoading(false);
    }
  };

  const handleLoadMoreSessions = async () => {
    if (isLoadingMoreSessions || sessions.length >= totalSessionCount) return;
    setIsLoadingMoreSessions(true);
    try {
      const nextPage = await loadAttendanceSessionPage(sessions.length, 100, offerings);
      setSessions((previous) => [...previous, ...nextPage.sessions]);
      setSessionSummaries((previous) => [...previous, ...nextPage.sessionSummaries]);
      setTotalSessionCount(nextPage.totalSessionCount);
    } catch (error: unknown) {
      setMessage({ text: error instanceof Error ? error.message : 'পুরোনো হাজিরা রেকর্ড লোড করা যায়নি।', type: 'error' });
    } finally {
      setIsLoadingMoreSessions(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Header & Mode Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-800" />
            <span>দৈনন্দিন উপস্থিতি (হাজিরা) ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            {currentUser.role === 'teacher' ? 'যেকোনো সক্রিয় কোর্সে নতুন হাজিরা জমা দিন; পুরোনো রেকর্ড কেবল দেখা যাবে।' : 'মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ · হাজিরা ব্যবস্থাপনা'}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-center">
          <button
            type="button"
            onClick={() => {
              setEditingSessionId(null);
              setClassDate('');
              setSelectedCourseId('');
              setSelectedOfferingId('');
              setSelectedOfferingSession('');
              setSelectedOfferingYear('');
              setCourseTitle('');
              setSelectedSemester('');
              setStartTime('');
              setSearchQuery('');
              setAttendanceMap(Object.fromEntries(allStudents.map((student) => [student.id, { status: 'unmarked' as const, note: '' }])));
              setMessage(null);
              setMode('create');
            }}
            className={`col-span-2 w-full justify-center py-2 px-3.5 text-xs font-semibold rounded-lg border border-stone-800/80 dark:border-stone-500 transition-colors flex items-center gap-1.5 cursor-pointer sm:col-span-1 sm:w-auto ${
              mode === 'create'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>নতুন হাজিরা গ্রহণ</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('list')}
            className={`col-span-1 min-w-0 w-full justify-center py-2 px-2 sm:px-3.5 text-xs font-semibold rounded-lg border border-stone-800/80 dark:border-stone-500 transition-colors flex items-center gap-1.5 cursor-pointer sm:col-span-1 sm:w-auto ${
              mode === 'list'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>পূর্ববর্তী হাজিরার তালিকা ({toBengaliNumber(sessions.length)})</span>
          </button>
          {canManageHistoricalAttendance && <button
            type="button"
            onClick={() => { setMode('audit'); void handleLoadAuditEvents(false); }}
            className={`col-span-1 min-w-0 w-full justify-center py-2 px-2 sm:px-3.5 text-xs font-semibold rounded-lg border border-stone-800/80 dark:border-stone-500 transition-colors flex items-center gap-1.5 cursor-pointer sm:col-span-1 sm:w-auto ${
              mode === 'audit'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>অডিট লগ</span>
          </button>}
        </div>
      </div>

      {attendanceDataError && <div className="p-4 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs">হাজিরার তথ্য লোড হয়নি: {attendanceDataError}</div>}
      {attendanceDataLoading && <div className="p-4 rounded-xl bg-stone-50 text-stone-600 text-xs">সার্ভার থেকে হাজিরার তথ্য লোড হচ্ছে...</div>}

      {message && (
        <div className={`p-4 rounded-xl text-xs font-medium flex items-center gap-2.5 ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {message.type === 'success' ? <Check className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Mode 1: Create or Edit Attendance Session */}
      {mode === 'create' && (
        <form onSubmit={handleSaveAttendance} className="space-y-6">
          {/* Session Parameters Card */}
          <div className="bg-white dark:bg-stone-900 p-5 sm:p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-sm font-bold text-stone-800 uppercase tracking-wider font-serif-bn">
                {editingSessionId ? 'হাজিরা সেশন সম্পাদনা করুন' : 'নতুন ক্লাস অধিবেশন নির্ধারণ'}
              </h2>
              <span className="text-xs text-stone-500">
                নীতি: {getLateCreditRuleLabel(settings.late_credit_weight)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              {/* Date */}
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  ক্লাসের তারিখ <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={classDate}
                  onChange={(e) => setClassDate(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
                />
              </div>

              {/* Academic selection: Session → Year → Course */}
              <div className="sm:col-span-2 lg:col-span-4">
                <CourseOfferingSelect
                  sessions={academicSessions}
                  offerings={offerings}
                  value={selectedOfferingId}
                  selectedSessionId={selectedOfferingSession}
                  selectedYear={selectedOfferingYear}
                  onSessionChange={(value) => {
                    setSelectedOfferingSession(value);
                    setSelectedOfferingYear('');
                    handleOfferingChange('');
                  }}
                  onYearChange={(value) => {
                    setSelectedOfferingYear(value);
                    handleOfferingChange('');
                  }}
                  onOfferingChange={handleOfferingChange}
                />
              </div>

              {/* Course title */}
              <div>
                <label className="block font-medium text-stone-700 mb-1">কোর্সের নাম <span className="text-rose-600">*</span></label>
                <input type="text" required readOnly value={courseTitle} placeholder="কোর্স নির্বাচন করলে নাম দেখাবে" className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs bg-stone-50" />
              </div>

              <div className="flex items-end text-xs text-stone-600"><span>নির্বাচিত বর্ষ: {selectedOffering ? yearLabels[selectedOffering.year - 1] : '—'} · সেশন: {selectedOffering?.session.session_name || '—'}</span></div>

              {/* Start Time */}
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  ক্লাসের সময়
                </label>
                <input
                  type="text"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  placeholder="যেমন: ১০:০০"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-700 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Student Roster & Attendance Marking */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 bg-stone-50 dark:bg-stone-800 border-b border-stone-200 dark:border-stone-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-800">
                  শিক্ষার্থী তালিকা ({toBengaliNumber(eligibleStudents.length)} জন শিক্ষার্থী)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  সার্চ করে তালিকা দেখুন; সংরক্ষণের সময় নির্বাচিত বর্ষের সব শিক্ষার্থীর উপস্থিতি যাচাই হবে।
                </p>
              </div>

              <div className="flex w-full min-w-0 flex-col sm:w-auto sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative w-full min-w-0 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="নাম বা রোল দিয়ে খুঁজুন..."
                    className="w-full pl-8 pr-3 py-2.5 text-sm bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 border border-stone-300 dark:border-stone-600 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:outline-none placeholder:text-stone-400"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  disabled={!selectedOffering || semesterStudents.length === 0 || studentsLoading || Boolean(studentsLoadError)}
                  aria-label="নির্বাচিত বর্ষের সকল শিক্ষার্থীকে উপস্থিত হিসেবে চিহ্নিত করুন"
                  className="w-full sm:w-auto min-h-11 justify-center py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 disabled:bg-stone-300 disabled:text-stone-500 disabled:border-stone-300 dark:disabled:bg-stone-700 dark:disabled:text-stone-400 text-white rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>সকলকে উপস্থিত করুন</span>
                </button>
              </div>
            </div>

            {studentsLoadError ? (
              <div className="p-5 text-center text-rose-700 bg-rose-50 text-xs">{studentsLoadError}</div>
            ) : studentsLoading ? (
              <div className="p-12 text-center text-stone-500 text-xs">অনুমোদিত শিক্ষার্থীদের তালিকা লোড হচ্ছে...</div>
            ) : eligibleStudents.length === 0 ? (
              <div className="p-12 text-center text-stone-500 text-xs">
                নির্বাচিত বর্ষে কোনো সক্রিয় ও অনুমোদিত শিক্ষার্থী পাওয়া যায়নি। শিক্ষার্থী ব্যবস্থাপনায় শিক্ষার্থীর বর্ষ ও অ্যাকাউন্টের অবস্থা যাচাই করুন।
              </div>
            ) : (
              <div className="divide-y divide-stone-200">
                {eligibleStudents.map((student) => {
                  const curr = attendanceMap[student.id] || { status: 'unmarked' as const, note: '' };
                  return (
                    <div
                      key={student.id}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                    >
                      {/* Student info */}
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-100 flex items-center justify-center font-bold text-sm shrink-0">
                          {toBengaliNumber(student.roll_number)}
                        </div>
                        <div>
                          <div className="font-semibold text-stone-900 text-sm">
                            {student.full_name}
                          </div>
                          <div className="text-xs text-stone-500 flex items-center gap-2">
                            <span>রোল: {toBengaliNumber(student.roll_number)}</span>
                            <span aria-hidden="true">·</span>
                            <span>রেজি: {toBengaliNumber(student.reg_number)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{student.session}</span>
                          </div>
                        </div>
                      </div>

                      {/* Status selectors & optional note */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                        {/* Attendance status toggle buttons */}
                        <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-lg border border-stone-200 dark:border-stone-700 gap-1">
                          <button
                            type="button"
                            onClick={() => handleSetStatus(student.id, 'present')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer ${
                              curr.status === 'present'
                                ? 'bg-emerald-700 text-white shadow-xs'
                                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>উপস্থিত</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetStatus(student.id, 'late')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer ${
                              curr.status === 'late'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>দেরি</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetStatus(student.id, 'absent')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer ${
                              curr.status === 'absent'
                                ? 'bg-rose-700 text-white shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>অনুপস্থিত</span>
                          </button>
                        </div>

                        {/* Note input */}
                        <input
                          type="text"
                          value={curr.note}
                          onChange={(e) => handleSetNote(student.id, e.target.value)}
                          placeholder="মন্তব্য (ঐচ্ছিক)..."
                          className="px-2.5 py-2 text-xs border border-stone-300 dark:border-stone-600 rounded-md bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:ring-1 focus:ring-emerald-700 w-full sm:w-44"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Submit Action */}
            <div className="p-4 bg-stone-100 border-t border-stone-200 flex items-center justify-between">
              <span className="text-xs text-stone-600">
                সকল শিক্ষার্থীর তথ্য সতর্কতার সাথে যাচাই করে সংরক্ষণ করুন
              </span>

              <button
                type="submit"
                disabled={isSaving || attendanceDataLoading || Boolean(attendanceDataError) || studentsLoading || Boolean(studentsLoadError)}
                className="py-2.5 px-6 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-medium rounded-lg text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'সংরক্ষণ করা হচ্ছে...' : 'হাজিরা সম্পন্ন করুন'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Mode 2: List of Past Attendance Sessions */}
      {mode === 'audit' && canManageHistoricalAttendance && (
        <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-stone-200 dark:border-stone-700">
            <h2 className="text-base font-bold text-stone-900">উপস্থিতি পরিবর্তনের অডিট লগ</h2>
            <p className="text-xs text-stone-500 mt-1">প্রতিটি নতুন জমা, সম্পাদনা ও মুছে ফেলার সঙ্গে সংরক্ষিত কার্যসম্পাদনকারী, সময় এবং আগের/পরের পরিবর্তনের তথ্য।</p>
          </div>
          {auditError && <div role="alert" className={`p-4 text-xs border ${auditSchemaUnavailable ? "text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-200 dark:bg-amber-950/50 dark:border-amber-500/30" : "text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-200 dark:bg-rose-950/50 dark:border-rose-500/30"}`}>{auditError}</div>}
          {auditLoading && auditEvents.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500">অডিট লগ লোড হচ্ছে...</div>
          ) : auditEvents.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500">এখনো কোনো অডিট ইভেন্ট পাওয়া যায়নি।</div>
          ) : (
            <div className="divide-y divide-stone-200">
              {auditEvents.map((event) => (
                <article key={event.id} className="p-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div className="text-sm font-semibold text-stone-900">{event.actor_name}</div>
                    <time className="text-xs text-stone-500">{new Date(event.created_at).toLocaleString('bn-BD')}</time>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs text-stone-600">
                    <span className="rounded bg-stone-100 px-2 py-1">{event.action === 'INSERT' ? 'নতুন জমা' : event.action === 'UPDATE' ? 'সম্পাদনা' : 'মুছে ফেলা'}</span>
                    <span className="rounded bg-stone-100 px-2 py-1">{event.resource_type === 'attendance_session' ? 'হাজিরা সেশন' : 'শিক্ষার্থীর হাজিরা'}</span>
                    <span className="rounded bg-stone-100 px-2 py-1">ভূমিকা: {event.actor_role === "super_admin" ? "সুপার অ্যাডমিন" : event.actor_role === "department_admin" ? "বিভাগীয় প্রশাসক" : event.actor_role === "teacher" ? "শিক্ষক" : event.actor_role === "admin" ? "অ্যাডমিন" : "অজানা"}</span>
                  </div>
                  <details className="text-xs">
                    <summary className="cursor-pointer text-emerald-800 font-medium">আগের ও পরের অবস্থা দেখুন</summary>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-700 mb-1">আগের অবস্থা</div>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-stone-50 border border-stone-200 p-3 text-[11px]">{event.before_data ? JSON.stringify(event.before_data, null, 2) : '—'}</pre>
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-700 mb-1">পরের অবস্থা</div>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-stone-50 border border-stone-200 p-3 text-[11px]">{event.after_data ? JSON.stringify(event.after_data, null, 2) : '—'}</pre>
                      </div>
                    </div>
                  </details>
                </article>
              ))}
            </div>
          )}
          {auditHasMore && (
            <div className="p-4 border-t border-stone-200 flex justify-center">
              <button type="button" onClick={() => void handleLoadAuditEvents(true)} disabled={auditLoading} className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50">
                {auditLoading ? 'লোড হচ্ছে...' : 'আরও পুরোনো অডিট লগ দেখুন'}
              </button>
            </div>
          )}
        </section>
      )}

      {mode === 'list' && (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-stone-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900 font-serif-bn">
              পূর্ববর্তী ক্লাসের হাজিরা রেকর্ড
            </h2>
            <span className="text-xs text-stone-500">
              সাম্প্রতিক {toBengaliNumber(sessions.length)} / মোট {toBengaliNumber(totalSessionCount)} টি
            </span>
          </div>

          {sessions.length === 0 ? (
            <div className="p-12 text-center text-stone-500 text-xs">
              এখনো কোনো ক্লাসের হাজিরা গ্রহণ করা হয়নি
            </div>
          ) : (
            <div className="divide-y divide-stone-200">
              {sessions.map((sess) => {
                const summary = sessionSummaries.find((item) => item.session_id === sess.id);
                const presentC = summary?.present_count || 0;
                const lateC = summary?.late_count || 0;
                const absentC = summary?.absent_count || 0;

                return (
                  <div
                    key={sess.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-900 text-sm">
                          {sess.course_title}
                        </span>
                        <span className="text-xs bg-stone-100 text-stone-700 px-2 py-0.5 rounded">
                          {sess.semester}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 flex items-center gap-2">
                        <span>তারিখ: {formatBengaliDate(sess.class_date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>সময়: {sess.start_time}</span>
                        <span aria-hidden="true">·</span>
                        <span>দেরিতে উপস্থিতি ক্রেডিট: {toBengaliNumber(sess.late_credit_rule * 100)}%</span>
                      </div>
                      <div className="pt-1 flex items-center gap-3 text-xs">
                        <span className="text-emerald-700 font-medium">
                          উপস্থিত: {toBengaliNumber(presentC)} জন
                        </span>
                        <span className="text-amber-700 font-medium">
                          দেরি: {toBengaliNumber(lateC)} জন
                        </span>
                        <span className="text-rose-700 font-medium">
                          অনুপস্থিত: {toBengaliNumber(absentC)} জন
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {currentUser.role !== 'teacher' && <button
                        type="button"
                        onClick={() => handleEditPastSession(sess.id)}
                        className="py-1.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>সম্পাদনা</span>
                      </button>}
                      {currentUser.role !== 'teacher' && <button
                        type="button"
                        onClick={() => handleDeleteSession(sess.id)}
                        className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>মুছে ফেলুন</span>
                      </button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {sessions.length < totalSessionCount && (
            <div className="p-4 border-t border-stone-200 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMoreSessions}
                disabled={isLoadingMoreSessions}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                {isLoadingMoreSessions ? 'লোড হচ্ছে...' : 'আরও পুরোনো রেকর্ড দেখুন'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

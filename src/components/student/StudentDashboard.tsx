import React, { useEffect, useState } from 'react';
import { UserProfile, AttendanceSettings, AttendanceSession, AttendanceRecord, StudentAttendanceStats } from '../../types';
import { supabase } from '../../lib/supabase/client';
import { loadStudentAttendanceWorkspace } from '../../lib/attendance/repository';
import { 
  formatBengaliPercent, 
  toBengaliNumber, 
  formatBengaliDate, 
  getAttendanceStatusLabel, 
  getAttendanceStatusClasses,
  getLateCreditRuleLabel,
} from '../../lib/utils/bengali';
import { 
  User, 
  Calendar, 
  BookOpen, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Phone, 
  MessageSquare, 
  Edit3, 
  Save, 
  X,
  KeyRound,
} from 'lucide-react';

interface StudentDashboardProps {
  currentUser: UserProfile;
  onNavigate: (view: string) => void;
  onOpenChangePassword?: () => void;
  onOpenVerification?: () => void;
  onProfileUpdated?: (user: UserProfile) => void;
  previewMode?: boolean;
  compactLayout?: boolean;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ 
  currentUser, 
  onNavigate,
  onOpenChangePassword,
  onOpenVerification,
  onProfileUpdated,
  previewMode = false,
  compactLayout = false,
}) => {
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [stats, setStats] = useState<StudentAttendanceStats>({
    totalClasses: 0, presentCount: 0, lateCount: 0, absentCount: 0,
    attendanceCredits: 0, attendancePercentage: 0, monthlyBreakdown: [], courseBreakdown: [],
  });
  const [allRecords, setAllRecords] = useState<{ session: AttendanceSession; record: AttendanceRecord }[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [attendanceError, setAttendanceError] = useState('');
  const [visibleRecordCount, setVisibleRecordCount] = useState(20);

  useEffect(() => {
    if (previewMode) {
      setSettings({
        id: 'role-preview-settings',
        late_credit_weight: 0.5,
        min_attendance_threshold: 75,
        department_name: 'দর্শন বিভাগ',
        head_of_department: 'নমুনা তথ্য',
        contact_email: '',
        contact_phone: '',
        updated_at: new Date(0).toISOString(),
      });
      setStats({
        totalClasses: 24,
        presentCount: 19,
        lateCount: 2,
        absentCount: 3,
        attendanceCredits: 20,
        attendancePercentage: 83.33,
        monthlyBreakdown: [
          { monthKey: '2026-11', monthNameBengali: 'নভেম্বর ২০২৬', total: 12, present: 10, late: 1, absent: 1, percentage: 87.5 },
          { monthKey: '2026-12', monthNameBengali: 'ডিসেম্বর ২০২৬', total: 12, present: 9, late: 1, absent: 2, percentage: 79.17 },
        ],
        courseBreakdown: [],
      });
      setAllRecords([]);
      setAttendanceError('');
      setAttendanceLoading(false);
      return;
    }

    let cancelled = false;
    loadStudentAttendanceWorkspace(currentUser.id).then((workspace) => {
      if (cancelled) return;
      setSettings(workspace.settings);
      const recordBySession = new Map(workspace.records.map((record) => [record.session_id, record]));
      const offeringById = new Map(workspace.offerings.map((offering) => [offering.id, offering]));
      const applicableSessions = workspace.sessions.filter((session) => {
        const hasRecord = recordBySession.has(session.id);
        if (!hasRecord) return false;
        if (!session.course_offering_id) return true;
        const offering = offeringById.get(session.course_offering_id);
        // Archived offerings may be hidden from student-facing metadata queries.
        // The attendance session's semester was validated against its offering
        // when saved, and its record is already scoped to this student by RLS.
        if (!offering) return session.semester === currentUser.semester;
        const yearLabel = ['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'][offering.year - 1];
        return offering.session.session_name === currentUser.session
          && yearLabel === currentUser.semester;
      });
      const studentRecords = applicableSessions.map((session) => ({
        session,
        record: recordBySession.get(session.id),
      })).filter((item): item is { session: AttendanceSession; record: AttendanceRecord } => item.record !== undefined)
        .sort((a, b) => b.session.class_date.localeCompare(a.session.class_date)
          || b.session.start_time.localeCompare(a.session.start_time));
      setAllRecords(studentRecords);
      setVisibleRecordCount(20);

      const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
      const monthly: Record<string, { total: number; present: number; late: number; absent: number; monthName: string }> = {};
      const course: Record<string, { total: number; present: number; late: number; absent: number; title: string }> = {};
      let presentCount = 0; let lateCount = 0; let absentCount = 0;
      for (const session of applicableSessions) {
        const record = recordBySession.get(session.id);
        const status = record?.status || 'absent';
        if (status === 'present') presentCount++;
        else if (status === 'late') lateCount++;
        else absentCount++;
        const date = new Date(session.class_date);
        const monthKey = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
        const monthName = months[date.getMonth()] + ' ' + date.getFullYear();
        if (!monthly[monthKey]) monthly[monthKey] = { total: 0, present: 0, late: 0, absent: 0, monthName };
        monthly[monthKey].total++;
        monthly[monthKey][status]++;
        const courseKey = session.course_title;
        if (!course[courseKey]) course[courseKey] = { total: 0, present: 0, late: 0, absent: 0, title: session.course_title };
        course[courseKey].total++;
        course[courseKey][status]++;
      }
      const totalClasses = applicableSessions.length;
      const attendanceCredits = presentCount + lateCount * workspace.settings.late_credit_weight;
      const attendancePercentage = totalClasses ? attendanceCredits / totalClasses * 100 : 0;
      const monthlyBreakdown = Object.keys(monthly).sort().reverse().map((key) => {
        const item = monthly[key];
        return { monthKey: key, monthNameBengali: item.monthName, total: item.total, present: item.present, late: item.late, absent: item.absent, percentage: item.total ? (item.present + item.late * workspace.settings.late_credit_weight) / item.total * 100 : 0 };
      });
      const courseBreakdown = Object.values(course).map((item) => ({
        courseTitle: item.title, total: item.total, present: item.present, late: item.late, absent: item.absent,
        percentage: item.total ? (item.present + item.late * workspace.settings.late_credit_weight) / item.total * 100 : 0,
      }));
      setStats({ totalClasses, presentCount, lateCount, absentCount, attendanceCredits, attendancePercentage, monthlyBreakdown, courseBreakdown });
      setAttendanceLoading(false);
    }).catch((error: unknown) => {
      if (!cancelled) {
        setAttendanceError(error instanceof Error ? error.message : 'উপস্থিতির তথ্য লোড করা যায়নি।');
        setAttendanceLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [currentUser.id, currentUser.session, currentUser.semester, previewMode]);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [guardianPhone, setGuardianPhone] = useState(currentUser.guardian_phone || '');
  const [profileMsg, setProfileMsg] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewMode || !fullName.trim()) return;
    if (!supabase) {
      setProfileMsg('সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।');
      return;
    }

    try {
      const updates = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        guardian_phone: guardianPhone.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('profiles').update(updates).eq('id', currentUser.id);
      if (error) throw error;

      const updatedUser: UserProfile = {
        ...currentUser,
        full_name: updates.full_name,
        phone: updates.phone || undefined,
        guardian_phone: updates.guardian_phone || undefined,
        updated_at: updates.updated_at,
      };
      onProfileUpdated?.(updatedUser);
      setProfileMsg('আপনার প্রোফাইল সফলভাবে Supabase-এ সংরক্ষিত হয়েছে।');
      window.setTimeout(() => {
        setIsEditingProfile(false);
        setProfileMsg('');
      }, 1200);
    } catch (error) {
      setProfileMsg(error instanceof Error ? error.message : 'প্রোফাইল সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const isBelowThreshold = settings && stats.totalClasses > 0 ? stats.attendancePercentage < settings.min_attendance_threshold : false;

  return (
    <div className={(compactLayout ? "max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5" : "max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6") + " dark:[&_.bg-white]:!bg-stone-900 dark:[&_.bg-stone-50]:!bg-stone-900 dark:[&_.bg-stone-100]:!bg-stone-800 dark:[&_.text-stone-900]:!text-stone-100 dark:[&_.text-stone-800]:!text-stone-200 dark:[&_.text-stone-700]:!text-stone-300 dark:[&_.text-stone-600]:!text-stone-300 dark:[&_.text-stone-500]:!text-stone-400 dark:[&_.border-stone-200]:!border-stone-700 dark:[&_.border-stone-300]:!border-stone-600 dark:[&_.border-stone-200\\/70]:!border-stone-700 dark:[&_.bg-emerald-50]:!bg-emerald-950 dark:[&_.text-emerald-800]:!text-emerald-300 dark:[&_.border-emerald-200]:!border-emerald-800"}>
      {/* Student Profile Card */}
      <div className={compactLayout ? "bg-white rounded-xl border border-stone-200 p-5 shadow-xs" : "bg-white rounded-2xl border border-stone-200 p-6 shadow-xs"}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-stone-200">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-800 text-white flex items-center justify-center font-bold text-2xl font-serif-bn shadow-md">
              {currentUser.full_name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold font-serif-bn text-stone-900">
                  {currentUser.full_name}
                </h1>
                <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  শিক্ষার্থী
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-1">
                মৌলভীবাজার সরকারি কলেজ · {currentUser.department}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!previewMode && onOpenChangePassword && (
              <button
                type="button"
                onClick={onOpenChangePassword}
                className="py-2 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                title="পাসওয়ার্ড পরিবর্তন করুন"
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                <span>পাসওয়ার্ড পরিবর্তন</span>
              </button>
            )}
          </div>
        </div>

        {/* Academic Meta Details */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-6 text-xs">
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70">
            <span className="text-stone-500 block mb-0.5">রোল নম্বর</span>
            <span className="font-bold text-stone-900 text-sm">
              {toBengaliNumber(currentUser.roll_number)}
            </span>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70">
            <span className="text-stone-500 block mb-0.5">রেজিস্ট্রেশন নম্বর</span>
            <span className="font-bold text-stone-900 text-sm">
              {toBengaliNumber(currentUser.reg_number)}
            </span>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70">
            <span className="text-stone-500 block mb-0.5">সেশন</span>
            <span className="font-semibold text-stone-900">
              {currentUser.session || 'তথ্য দেওয়া হয়নি'}
            </span>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70">
            <span className="text-stone-500 block mb-0.5">ব্যাচ</span>
            <span className="font-semibold text-stone-900">
              {currentUser.batch || 'তথ্য দেওয়া হয়নি'}
            </span>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70">
            <span className="text-stone-500 block mb-0.5">বর্ষ</span>
            <span className="font-semibold text-stone-900">
              {currentUser.semester || 'তথ্য দেওয়া হয়নি'}
            </span>
          </div>
          {!previewMode && <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/70 flex items-center">
            <button
              type="button"
              onClick={() => setIsEditingProfile(!isEditingProfile)}
              className="w-full py-2 px-3 text-xs font-medium text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>তথ্য পরিবর্তন</span>
            </button>
          </div>}
        </div>

        {/* Profile Edit Inline Panel */}
        {!previewMode && isEditingProfile && (
          <form onSubmit={handleSaveProfile} className="mt-6 p-4 bg-stone-50 rounded-xl border border-stone-300 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                শিক্ষার্থী ও অভিভাবকের যোগাযোগ নম্বর সম্পাদনা
              </h3>
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {profileMsg && (
              <div className="p-2 bg-emerald-100 text-emerald-800 text-xs rounded-md">
                {profileMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  শিক্ষার্থীর পূর্ণ নাম (পরিবর্তনযোগ্য) <span className="text-rose-600">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="আপনার পূর্ণ নাম লিখুন..."
                  className="w-full px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:ring-1 focus:ring-emerald-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  শিক্ষার্থীর নিজস্ব মোবাইল নম্বর:
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:ring-1 focus:ring-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  অভিভাবকের মোবাইল নম্বর (SMS ও WhatsApp এর জন্য):
                </label>
                <input
                  type="text"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:ring-1 focus:ring-emerald-700"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="px-3 py-1.5 text-xs border border-stone-300 rounded-md bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs bg-emerald-800 hover:bg-emerald-900 text-white rounded-md flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>সংরক্ষণ করুন</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {attendanceError && <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">উপস্থিতির তথ্য লোড হয়নি: {attendanceError}</div>}
      {attendanceLoading && <div className="p-4 rounded-xl bg-stone-50 text-stone-600 text-xs">Supabase থেকে উপস্থিতির তথ্য লোড হচ্ছে...</div>}

      {/* Attendance Big Stats Cards */}
      <div className={compactLayout ? "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3" : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"}>
        {/* Attendance Percentage */}
        <div className={`${compactLayout ? 'lg:col-span-2 p-5 rounded-xl' : 'p-6 rounded-2xl'} border shadow-xs ${
          isBelowThreshold 
            ? 'bg-rose-50/50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800' 
            : 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
              বর্তমান উপস্থিতি
            </span>
            {isBelowThreshold ? (
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            )}
          </div>
          <div className="mt-3">
            <div className={`text-4xl font-extrabold font-serif-bn ${
              isBelowThreshold ? 'text-rose-700 dark:text-rose-200' : 'text-emerald-800 dark:text-emerald-200'
            }`}>
              {stats.totalClasses > 0 ? formatBengaliPercent(stats.attendancePercentage) : 'তথ্য নেই'}
            </div>
            <div className="mt-2 text-xs text-stone-600 dark:text-stone-300 flex items-center justify-between">
              <span>জাতীয় বিশ্ববিদ্যালয়ের লক্ষ্যমাত্রা:</span>
              <span className="font-semibold text-stone-800 dark:text-stone-100">
                {settings ? toBengaliNumber(settings.min_attendance_threshold) : '—'}%
              </span>
            </div>
            {isBelowThreshold && (
              <div className="mt-2 text-[11px] text-rose-700 font-medium dark:text-rose-200">
                সতর্কতা: আপনার উপস্থিতি আবশ্যকীয় ৭৫% এর নিচে রয়েছে।
              </div>
            )}
          </div>
        </div>

        {/* Present Count */}
        <div className={compactLayout ? "p-5 bg-white rounded-xl border border-stone-200 shadow-xs" : "p-6 bg-white rounded-2xl border border-stone-200 shadow-xs"}>
          <div className="flex items-center justify-between text-stone-600">
            <span className="text-xs font-bold uppercase tracking-wider">উপস্থিত ক্লাস</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="mt-3">
            <div className="text-3xl font-extrabold text-stone-900 font-serif-bn">
              {toBengaliNumber(stats.presentCount)} <span className="text-sm font-normal text-stone-500">টি</span>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              মোট {toBengaliNumber(stats.totalClasses)}টি অনুষ্ঠিত ক্লাসের মধ্যে
            </p>
          </div>
        </div>

        {/* Late Count */}
        <div className={compactLayout ? "p-5 bg-white rounded-xl border border-stone-200 shadow-xs" : "p-6 bg-white rounded-2xl border border-stone-200 shadow-xs"}>
          <div className="flex items-center justify-between text-stone-600">
            <span className="text-xs font-bold uppercase tracking-wider">দেরিতে উপস্থিতি</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-3">
            <div className="text-3xl font-extrabold text-stone-900 font-serif-bn">
              {toBengaliNumber(stats.lateCount)} <span className="text-sm font-normal text-stone-500">টি</span>
            </div>
            <p className="mt-2 text-[11px] text-stone-500">
              {settings ? getLateCreditRuleLabel(settings.late_credit_weight) : '—'}
            </p>
          </div>
        </div>

        {/* Absent Count */}
        <div className={compactLayout ? "p-5 bg-white rounded-xl border border-stone-200 shadow-xs" : "p-6 bg-white rounded-2xl border border-stone-200 shadow-xs"}>
          <div className="flex items-center justify-between text-stone-600">
            <span className="text-xs font-bold uppercase tracking-wider">অনুপস্থিত ক্লাস</span>
            <AlertTriangle className="w-5 h-5 text-rose-600" />
          </div>
          <div className="mt-3">
            <div className="text-3xl font-extrabold text-rose-600 font-serif-bn">
              {toBengaliNumber(stats.absentCount)} <span className="text-sm font-normal text-stone-500">টি</span>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              অনুপস্থিতির কারণে ক্রেডিট কর্তন
            </p>
          </div>
        </div>
      </div>

      {/* Attendance Calculation Formula Transparency Notice */}
      <div className="p-4 bg-stone-100 rounded-xl border border-stone-200 text-xs text-stone-700 flex items-start gap-3">
        <Clock className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-stone-900">উপস্থিতি গণনার প্রাতিষ্ঠানিক সূত্র: </span>
          {settings ? <>উপস্থিতি হার = [উপস্থিতির সংখ্যা + (দেরিতে উপস্থিতি × {toBengaliNumber(settings.late_credit_weight)})] ÷ মোট অনুষ্ঠিত ক্লাস × ১০০%। বর্তমানে দেরিতে উপস্থিতির জন্য {toBengaliNumber(Math.round(settings.late_credit_weight * 100))}% ক্রেডিট কার্যকর রয়েছে।</> : 'উপস্থিতির নীতিমালা লোড হচ্ছে...'}
        </div>
      </div>

      {/* Grid: Attendance Breakdown & Recent Logs */}
      <div className={compactLayout ? "grid grid-cols-1 lg:grid-cols-12 gap-5" : "grid grid-cols-1 lg:grid-cols-12 gap-8"}>
        {/* Left Column: Recent Class Attendance Records (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-200 pb-2">
            <h3 className="font-bold text-stone-900 font-serif-bn text-lg">
              সাম্প্রতিক ক্লাসের হাজিরা হিস্ট্রি
            </h3>
            <span className="text-xs text-stone-500">
              মোট রেকর্ড: {toBengaliNumber(allRecords.length)} টি
            </span>
          </div>

          {allRecords.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-xl border border-stone-200 text-stone-500 text-xs">
              {previewMode ? 'এটি নমুনা প্রিভিউ; বাস্তব উপস্থিতির রেকর্ড এখানে লোড করা হয়নি।' : 'এখনো কোনো ক্লাসের উপস্থিতি রেকর্ড করা হয়নি'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {allRecords.slice(0, visibleRecordCount).map(({ session, record }) => (
                <div
                  key={session.id}
                  className="p-4 bg-white rounded-xl border border-stone-200 shadow-2xs flex items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900 text-sm">
                        {session.course_title}
                      </span>
                    </div>
                    <div className="text-xs text-stone-500 flex items-center gap-2">
                      <span>{formatBengaliDate(session.class_date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>সময়: {session.start_time}</span>
                      <span aria-hidden="true">·</span>
                      <span>{session.semester}</span>
                    </div>
                    {record?.note && (
                      <p className="text-[11px] text-stone-600 italic">
                        মন্তব্য: {record.note}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    <span className={`inline-block px-3 py-1 rounded-md text-xs font-semibold border ${getAttendanceStatusClasses(record?.status || 'absent')}`}>
                      {getAttendanceStatusLabel(record?.status || 'absent')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {allRecords.length > visibleRecordCount && (
            <button
              type="button"
              onClick={() => setVisibleRecordCount((count) => Math.min(count + 20, allRecords.length))}
              className="w-full py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700"
            >
              আরও {toBengaliNumber(Math.min(20, allRecords.length - visibleRecordCount))}টি রেকর্ড দেখুন
            </button>
          )}
        </div>

        {/* Right Column: Monthly Breakdown & Quick Actions (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Monthly Breakdown */}
          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-4">
            <h3 className="font-bold text-stone-900 font-serif-bn text-base border-b border-stone-200 pb-2">
              মাসভিত্তিক উপস্থিতির হার
            </h3>

            {stats.monthlyBreakdown.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-4">
                মাসভিত্তিক কোনো তথ্য পাওয়া যায়নি
              </p>
            ) : (
              <div className="space-y-3">
                {stats.monthlyBreakdown.map((item) => (
                  <div key={item.monthKey} className="space-y-1 text-xs">
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium">{item.monthNameBengali}</span>
                      <span className="font-bold text-stone-900">
                        {formatBengaliPercent(item.percentage)}
                      </span>
                    </div>
                    <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          item.percentage >= 75 ? 'bg-emerald-600' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, item.percentage)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-stone-500">
                      <span>মোট: {toBengaliNumber(item.total)} টি ক্লাস</span>
                      <span>
                        উপস্থিত: {toBengaliNumber(item.present)} · দেরি: {toBengaliNumber(item.late)} · অনুপস্থিত: {toBengaliNumber(item.absent)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Academic Actions */}
          <div className="bg-stone-50 p-5 rounded-2xl border border-stone-200 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
              দ্রুত লিঙ্ক ও সেবা
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('routine')}
                className="p-3 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-stone-800"
              >
                <Calendar className="w-5 h-5 text-emerald-800" />
                <span>ক্লাস রুটিন</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className="p-3 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-stone-800"
              >
                <BookOpen className="w-5 h-5 text-emerald-800" />
                <span>স্টাডি ম্যাটেরিয়াল</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('notices')}
                className="p-3 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-stone-800"
              >
                <Clock className="w-5 h-5 text-emerald-800" />
                <span>নোটিশ বোর্ড</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="p-3 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-stone-800"
              >
                <MessageSquare className="w-5 h-5 text-emerald-800" />
                <span>শিক্ষকের বার্তা ও যোগাযোগ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};

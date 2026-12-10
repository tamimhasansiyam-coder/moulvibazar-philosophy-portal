import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { loadAttendanceWorkspace } from '../../lib/attendance/repository';
import { AttendanceSession, AttendanceSettings, AuditLog, UserProfile } from '../../types';
import { 
  toBengaliNumber, 
  formatBengaliPercent, 
  formatBengaliDate, 
  formatBengaliDateTime,
  getLateCreditRuleLabel, 
} from '../../lib/utils/bengali';
import { 
  Users, 
  UserCheck, 
  Calendar, 
  Bell, 
  BookOpen, 
  Clock, 
  Settings, 
  Plus, 
  FileText, 
  ShieldCheck, 
  TrendingUp, 
  ArrowRight,
  Activity,
  Edit3,
  KeyRound,
} from 'lucide-react';

interface AdminDashboardProps {
  currentUser: UserProfile;
  onNavigate: (view: string) => void;
  onOpenProfileEdit?: () => void;
  onOpenChangePassword?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ 
  currentUser, 
  onNavigate,
  onOpenProfileEdit,
  onOpenChangePassword,
}) => {
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<Awaited<ReturnType<typeof loadAttendanceWorkspace>>['records']>([]);
  const [overallAvgAttendance, setOverallAvgAttendance] = useState<number | null>(null);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [headOfDepartment, setHeadOfDepartment] = useState('');
  const [registeredStudentCount, setRegisteredStudentCount] = useState(0);
  const [noticeCount, setNoticeCount] = useState(0);
  const [materialCount, setMaterialCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [dataError, setDataError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadDashboard = async () => {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const [
        workspace,
        studentCountResult,
        profileResult,
        noticeResult,
        materialResult,
        auditResult,
        settingsResult,
      ] = await Promise.all([
        loadAttendanceWorkspace(),
        supabase.from('profiles').select('id', { count: 'exact', head: true })
          .eq('role', 'student').eq('status', 'active'),
        supabase.from('profiles').select('id,semester')
          .eq('role', 'student').eq('status', 'active'),
        supabase.from('notices').select('id', { count: 'exact', head: true }),
        supabase.from('study_materials').select('id', { count: 'exact', head: true }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(5),
        supabase.from('attendance_settings')
          .select('id,late_credit_weight,min_attendance_threshold,department_name,head_of_department,contact_email,contact_phone,updated_by,updated_at')
          .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      const failure = studentCountResult.error || profileResult.error || noticeResult.error ||
        materialResult.error || auditResult.error || settingsResult.error;
      if (failure) throw failure;
      if (cancelled) return;

      const policy: AttendanceSettings | null = settingsResult.data ? {
        id: String(settingsResult.data.id),
        late_credit_weight: Number(settingsResult.data.late_credit_weight),
        min_attendance_threshold: Number(settingsResult.data.min_attendance_threshold),
        department_name: String(settingsResult.data.department_name || ''),
        head_of_department: String(settingsResult.data.head_of_department || ''),
        contact_email: String(settingsResult.data.contact_email || ''),
        contact_phone: String(settingsResult.data.contact_phone || ''),
        updated_by: settingsResult.data.updated_by ? String(settingsResult.data.updated_by) : undefined,
        updated_at: String(settingsResult.data.updated_at),
      } : null;

      setSessions(workspace.sessions);
      setAttendanceRecords(workspace.records);
      setSettings(policy);
      setHeadOfDepartment(policy?.head_of_department || '');
      setRegisteredStudentCount(studentCountResult.count || 0);
      setNoticeCount(noticeResult.count || 0);
      setMaterialCount(materialResult.count || 0);
      setAuditLogs((auditResult.data || []) as AuditLog[]);

      if (!policy) {
        setOverallAvgAttendance(null);
        return;
      }
      let totalClasses = 0;
      let totalCredits = 0;
      for (const student of profileResult.data || []) {
        const applicable = workspace.sessions.filter((session) => {
          const hasRecord = workspace.records.some((record) => record.session_id === session.id && record.student_id === student.id);
          return hasRecord || (student.semester ? session.semester.includes(student.semester) : true);
        });
        for (const session of applicable) {
          const record = workspace.records.find((item) => item.session_id === session.id && item.student_id === student.id);
          totalClasses++;
          if (record?.status === 'present') totalCredits++;
          else if (record?.status === 'late') totalCredits += policy.late_credit_weight;
        }
      }
      setOverallAvgAttendance(totalClasses > 0 ? totalCredits / totalClasses * 100 : null);
    };
    loadDashboard().catch((error: unknown) => {
      if (!cancelled) setDataError(error instanceof Error ? error.message : 'ড্যাশবোর্ডের তথ্য লোড করা যায়নি।');
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Welcome Banner */}
      <div className="bg-gradient-to-r from-emerald-900 to-teal-950 text-white rounded-2xl p-6 sm:p-8 shadow-md border border-emerald-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            <span>মৌলভীবাজার সরকারি কলেজ · বিভাগীয় প্রশাসন</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold font-serif-bn">
              স্বাগতম, {currentUser.full_name}
            </h1>
            <div className="flex items-center gap-2">
              {onOpenProfileEdit && (
                <button
                  type="button"
                  onClick={onOpenProfileEdit}
                  className="inline-flex items-center gap-1 py-1 px-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
                  title="নাম ও পদবী পরিবর্তন করুন"
                >
                  <Edit3 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>নাম পরিবর্তন</span>
                </button>
              )}
              {onOpenChangePassword && (
                <button
                  type="button"
                  onClick={onOpenChangePassword}
                  className="inline-flex items-center gap-1 py-1 px-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
                  title="শিক্ষক অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করুন"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-300" />
                  <span>পাসওয়ার্ড পরিবর্তন</span>
                </button>
              )}
            </div>
          </div>
          <p className="text-xs font-semibold text-emerald-200">বিভাগীয় প্রধান</p>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-xl">
            দর্শন বিভাগের শিক্ষার্থীদের উপস্থিতি, ক্লাস রুটিন, স্টাডি ম্যাটেরিয়াল এবং প্রাতিষ্ঠানিক নোটিশ সার্বক্ষণিকভাবে পর্যবেক্ষণ ও পরিচালনা করুন।
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('admin-attendance')}
            className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>হাজিরা গ্রহণ করুন</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin-reports')}
            className="py-2.5 px-4 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>উপস্থিতি রিপোর্ট</span>
          </button>
        </div>
      </div>

      {dataError && <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">ড্যাশবোর্ডের লাইভ তথ্য লোড হয়নি: {dataError}</div>}

      {/* Primary Statistics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Students */}
        <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>মোট শিক্ষার্থী</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-stone-900 font-serif-bn">
            {toBengaliNumber(registeredStudentCount)} <span className="text-xs font-normal text-stone-500">জন</span>
          </div>
          <div className="text-[11px] text-emerald-700 font-medium">
            সক্রিয় অ্যাকাউন্ট: {toBengaliNumber(registeredStudentCount)} জন
          </div>
        </div>

        {/* Attendance Sessions */}
        <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>হাজিরা অধিবেশন</span>
            <Calendar className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-stone-900 font-serif-bn">
            {toBengaliNumber(sessions.length)} <span className="text-xs font-normal text-stone-500">টি</span>
          </div>
          <div className="text-[11px] text-stone-500">
            সর্বশেষ: {sessions[0] ? formatBengaliDate(sessions[0].class_date) : 'রেকর্ড নেই'}
          </div>
        </div>

        {/* Overall Department Attendance Average */}
        <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>গড় বিভাগীয় উপস্থিতি</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-emerald-800 font-serif-bn">
            {overallAvgAttendance === null ? 'তথ্য নেই' : formatBengaliPercent(overallAvgAttendance)}
          </div>
          <div className="text-[11px] text-stone-500">
            ন্যূনতম মানদণ্ড: {settings ? toBengaliNumber(settings.min_attendance_threshold) : '—'}%
          </div>
        </div>

        {/* Active Notices & Courses */}
        <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>নোটিশ ও স্টাডি ম্যাটেরিয়াল</span>
            <Bell className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-3xl font-extrabold text-stone-900 font-serif-bn">
            {toBengaliNumber(noticeCount + materialCount)} <span className="text-xs font-normal text-stone-500">টি</span>
          </div>
          <div className="text-[11px] text-stone-500">
            নোটিশ: {toBengaliNumber(noticeCount)} · লেকচার: {toBengaliNumber(materialCount)}
          </div>
        </div>
      </div>

      {/* Main Administrative Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Recent Attendance Sessions & Audit (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Recent Attendance Sessions */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-bold text-stone-900 font-serif-bn flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-800" />
                <span>সাম্প্রতিক ক্লাসের হাজিরা রেকর্ড</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('admin-attendance')}
                className="text-xs text-emerald-800 font-semibold hover:underline cursor-pointer"
              >
                সকল দেখুন
              </button>
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6">
                এখনো কোনো হাজিরা সেশন রেকর্ড করা হয়নি
              </p>
            ) : (
              <div className="space-y-3">
                {sessions.slice(0, 3).map((sess) => {
                  const records = attendanceRecords.filter((record) => record.session_id === sess.id);
                  const presentCount = records.filter((r) => r.status === 'present').length;
                  const lateCount = records.filter((r) => r.status === 'late').length;
                  const absentCount = records.filter((r) => r.status === 'absent').length;

                  return (
                    <div
                      key={sess.id}
                      className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900">
                          {sess.course_title}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {formatBengaliDate(sess.class_date)} · {sess.semester} · সময়: {sess.start_time}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-semibold text-emerald-800">
                          উপস্থিত: {toBengaliNumber(presentCount)} জন
                        </div>
                        <div className="text-[11px] text-stone-500">
                          দেরি: {toBengaliNumber(lateCount)} · অনুপস্থিত: {toBengaliNumber(absentCount)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Audit Logs */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base font-bold text-stone-900 font-serif-bn flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-800" />
                <span>সিস্টেম অডিট ট্রেইল (লগ)</span>
              </h2>
              <span className="text-xs text-stone-400">নিরাপত্তা নিরীক্ষা</span>
            </div>

            {auditLogs.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6">
                কোনো সাম্প্রতিক অডিট লগ পাওয়া যায়নি
              </p>
            ) : (
              <div className="space-y-2.5">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3 bg-stone-50 rounded-lg text-xs border border-stone-200/80 space-y-1">
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-stone-900">{log.action}: {log.details}</span>
                      <span className="text-stone-400 text-[11px]">{formatBengaliDateTime(log.created_at)}</span>
                    </div>
                    <div className="text-[11px] text-stone-500">
                      কর্তা: {log.actor_name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Administrative Tools & Settings (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Management Links */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-5 space-y-3">
            <h3 className="font-bold text-stone-900 font-serif-bn text-base border-b border-stone-200 pb-2">
              প্রশাসনিক সরঞ্জামাদি
            </h3>
            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('admin-students')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-emerald-800" />
                  <span>শিক্ষার্থী তালিকা ও অভিভাবক যোগাযোগ</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('notices')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-emerald-800" />
                  <span>নোটিশ তৈরি ও প্রকাশনা</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('routine')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-emerald-800" />
                  <span>ক্লাস রুটিন হালনাগাদ</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-emerald-800" />
                  <span>স্টাডি ম্যাটেরিয়াল আপলোড ও আর্কাইভ</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('admin-accounts')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-800" />
                  <span>অ্যাকাউন্ট ও ভূমিকা ব্যবস্থাপনা</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('admin-teachers')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-emerald-800" />
                  <span>শিক্ষক ও বিভাগীয় প্রধান ব্যবস্থাপনা</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('admin-settings')}
                className="w-full p-3 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition-colors cursor-pointer text-stone-800 font-medium"
              >
                <div className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-emerald-800" />
                  <span>উপস্থিতি নীতিমালা ও বিভাগীয় সেটিংস</span>
                </div>
                <ArrowRight className="w-4 h-4 text-stone-400" />
              </button>
            </div>
          </div>

          {/* Current Policy Overview */}
          <div className="bg-stone-100/90 rounded-2xl p-5 border border-stone-200 text-xs space-y-3">
            <h4 className="font-bold text-stone-800 font-serif-bn text-sm">
              কার্যকর উপস্থিতি নীতিমালা
            </h4>
            <div className="space-y-1.5 text-stone-600">
              <div className="flex justify-between">
                <span>দেরিতে উপস্থিতি ক্রেডিট:</span>
                <span className="font-semibold text-stone-900">
                  {settings ? `${toBengaliNumber(Math.round(settings.late_credit_weight * 100))}% ক্রেডিট` : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>আবশ্যকীয় ন্যূনতম উপস্থিতি:</span>
                <span className="font-semibold text-stone-900">
                  {settings ? toBengaliNumber(settings.min_attendance_threshold) : '—'}%
                </span>
              </div>
              <div className="flex justify-between">
                <span>বিভাগীয় প্রধান:</span>
                <span className="font-semibold text-stone-900">{headOfDepartment || 'তথ্য নেই'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

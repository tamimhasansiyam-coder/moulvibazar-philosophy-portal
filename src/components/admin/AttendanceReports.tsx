import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { loadAttendanceWorkspace } from '../../lib/attendance/repository';
import { UserProfile, Course, AttendanceSession, AttendanceRecord } from '../../types';
import { 
  toBengaliNumber, 
  formatBengaliPercent, 
  formatBengaliDate,
  getLateCreditRuleLabel,
} from '../../lib/utils/bengali';
import { exportToCsv } from '../../lib/utils/csv';
import { 
  FileText, 
  Download, 
  Printer, 
  Filter, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  Building 
} from 'lucide-react';

export const AttendanceReports: React.FC = () => {
  const [settings, setSettings] = useState({ id: '', late_credit_weight: 0.5, min_attendance_threshold: 75, department_name: 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ', head_of_department: 'বিভাগীয় প্রধান', contact_email: '', contact_phone: '', updated_at: new Date().toISOString() });
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const [workspace, profileResult] = await Promise.all([
        loadAttendanceWorkspace(),
        supabase.from('profiles').select('id,full_name,roll_number,reg_number,session,batch,semester,department,email,phone,role,status,created_at,updated_at').eq('role', 'student').eq('status', 'active').order('roll_number'),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (cancelled) return;
      setSettings(workspace.settings); setCourses(workspace.courses); setSessions(workspace.sessions); setRecords(workspace.records);
      setStudents((profileResult.data || []).map((row: any) => ({
        id: String(row.id), full_name: String(row.full_name || ''),
        roll_number: row.roll_number ? String(row.roll_number) : undefined, reg_number: row.reg_number ? String(row.reg_number) : undefined,
        session: row.session ? String(row.session) : undefined, batch: row.batch ? String(row.batch) : undefined, semester: row.semester ? String(row.semester) : undefined,
        department: String(row.department || 'দর্শন বিভাগ'), email: String(row.email || ''), phone: row.phone ? String(row.phone) : undefined,
        role: 'student', status: 'active', created_at: String(row.created_at || new Date().toISOString()), updated_at: String(row.updated_at || new Date().toISOString()),
      })));
      setLoading(false);
    };
    load().catch((error: unknown) => { if (!cancelled) { setLoadError(error instanceof Error ? error.message : 'রিপোর্টের তথ্য লোড করা যায়নি।'); setLoading(false); } });
    return () => { cancelled = true; };
  }, []);
  const [selectedSemester, setSelectedSemester] = useState('সকল সেমিস্টার');
  const [selectedSession, setSelectedSession] = useState('সকল শিক্ষাবর্ষ');
  const [selectedCourse, setSelectedCourse] = useState('সকল কোর্স');
  const [searchStudent, setSearchStudent] = useState('');
  const availableSessions = Array.from(new Set(students.map((s) => s.session).filter(Boolean)));
  const availableSemesters = Array.from(new Set(students.map((s) => s.semester).filter(Boolean)));
  const filteredStudents = students.filter((student) => {
    if (selectedSemester !== 'সকল সেমিস্টার' && student.semester !== selectedSemester) return false;
    if (selectedSession !== 'সকল শিক্ষাবর্ষ' && student.session !== selectedSession) return false;
    if (searchStudent.trim()) { const q = searchStudent.toLowerCase(); if (!student.full_name.toLowerCase().includes(q) && !student.roll_number?.includes(q)) return false; }
    return true;
  });
  const reportData = filteredStudents.map((student) => {
    const applicableSessions = sessions.filter((session) => {
      if (selectedSemester !== 'সকল সেমিস্টার' && session.semester !== selectedSemester) return false;
      if (selectedCourse !== 'সকল কোর্স' && session.course_id !== selectedCourse) return false;
      const hasRecord = records.some((record) => record.session_id === session.id && record.student_id === student.id);
      return selectedSemester !== 'সকল সেমিস্টার' || selectedCourse !== 'সকল কোর্স' ? true : hasRecord || (student.semester ? session.semester.includes(student.semester) : true);
    });
    let presentCount = 0; let lateCount = 0; let absentCount = 0;
    for (const session of applicableSessions) {
      const record = records.find((item) => item.session_id === session.id && item.student_id === student.id);
      const status = record?.status || 'absent';
      if (status === 'present') presentCount++; else if (status === 'late') lateCount++; else absentCount++;
    }
    const totalClasses = applicableSessions.length;
    const attendanceCredits = presentCount + lateCount * settings.late_credit_weight;
    const attendancePercentage = totalClasses ? attendanceCredits / totalClasses * 100 : 0;
    return { student, stats: { totalClasses, presentCount, lateCount, absentCount, attendanceCredits, attendancePercentage } };
  });
  // CSV Export handler
  const handleExportCsv = () => {
    const headers = [
      'শিক্ষার্থীর নাম',
      'রোল নম্বর',
      'রেজিস্ট্রেশন নম্বর',
      'শিক্ষাবর্ষ',
      'সেমিস্টার',
      'মোট ক্লাস',
      'উপস্থিত',
      'দেরি',
      'অনুপস্থিত',
      'অর্জিত ক্রেডিট',
      'উপস্থিতির শতকরা হার (%)',
      'অবস্থা',
    ];

    const rows = reportData.map(({ student, stats }) => {
      const statusLabel = stats.attendancePercentage >= settings.min_attendance_threshold
        ? 'নিয়মিত (যোগ্য)'
        : 'অনিয়মিত (ডিস-কলেজিয়েট ঝুঁকি)';

      return [
        student.full_name,
        student.roll_number || '',
        student.reg_number || '',
        student.session || '',
        student.semester || '',
        stats.totalClasses,
        stats.presentCount,
        stats.lateCount,
        stats.absentCount,
        stats.attendanceCredits.toFixed(1),
        `${stats.attendancePercentage.toFixed(1)}%`,
        statusLabel,
      ];
    });

    const filename = `MGC_Philosophy_Attendance_Report_${new Date().toISOString().split('T')[0]}`;
    exportToCsv(filename, headers, rows);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Printable Institutional Header (shown only on print) */}
      <div className="hidden print-only text-center pb-6 border-b border-stone-800 space-y-1">
        <h1 className="text-2xl font-bold font-serif-bn">মৌলভীবাজার সরকারি কলেজ</h1>
        <h2 className="text-xl font-semibold">দর্শন বিভাগ · শিক্ষার্থীদের সার্বিক উপস্থিতি বিবরণী</h2>
        <p className="text-xs text-stone-600">
          প্রতিবেদন তৈরির তারিখ: {formatBengaliDate(new Date())} · উপস্থিতি নীতিমালা: {getLateCreditRuleLabel(settings.late_credit_weight)}
        </p>
      </div>

      {/* Screen Header & Action Controls */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <FileText className="w-6 h-6 text-emerald-800" />
            <span>শিক্ষার্থী উপস্থিতি ও অ্যাকাডেমিক মূল্যায়ন রিপোর্ট</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            মৌলভীবাজার সরকারি কলেজ · জাতীয় বিশ্ববিদ্যালয় মানদণ্ড অনুযায়ী প্রস্তুতকৃত
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="py-2 px-3.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Excel / CSV ডাউনলোড</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="py-2 px-3.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="no-print bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-stone-800 uppercase tracking-wider">
          <Filter className="w-4 h-4 text-emerald-800" />
          <span>ফিল্টার ও অনুসন্ধান</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Semester */}
          <div>
            <label className="block text-stone-600 font-medium mb-1">সেমিস্টার / বর্ষ:</label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="সকল সেমিস্টার">সকল সেমিস্টার</option>
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>{sem}</option>
              ))}
            </select>
          </div>

          {/* Session */}
          <div>
            <label className="block text-stone-600 font-medium mb-1">শিক্ষাবর্ষ:</label>
            <select
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="সকল শিক্ষাবর্ষ">সকল শিক্ষাবর্ষ</option>
              {availableSessions.map((ses) => (
                <option key={ses} value={ses}>{ses}</option>
              ))}
            </select>
          </div>

          {/* Course */}
          <div>
            <label className="block text-stone-600 font-medium mb-1">নির্দিষ্ট কোর্স:</label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="সকল কোর্স">সকল কোর্স</option>
              {courses.map((crs) => (
                <option key={crs.id} value={crs.id}>
                  {crs.code}: {crs.title}
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div>
            <label className="block text-stone-600 font-medium mb-1">শিক্ষার্থী খুঁজুন:</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchStudent}
                onChange={(e) => setSearchStudent(e.target.value)}
                placeholder="রোল বা নাম..."
                className="w-full pl-8 pr-3 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {loadError && <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">রিপোর্ট লোড হয়নি: {loadError}</div>}
      {loading && <div className="p-4 rounded-xl bg-stone-50 text-stone-600 text-xs">Supabase থেকে উপস্থিতির রিপোর্ট লোড হচ্ছে...</div>}

      {/* Reports Summary Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between text-xs gap-2">
          <div className="font-semibold text-stone-800">
            রিপোর্টে প্রদর্শিত শিক্ষার্থী: {toBengaliNumber(reportData.length)} জন
          </div>
          <div className="text-stone-500">
            বাধ্যতামূলক উপস্থিতি: {toBengaliNumber(settings.min_attendance_threshold)}%
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-stone-500 text-xs">তথ্য লোড হচ্ছে...</div>
        ) : loadError ? (
          <div className="p-12 text-center text-rose-700 text-xs">সার্ভার থেকে রিপোর্ট আনা যায়নি।</div>
        ) : reportData.length === 0 ? (
          <div className="p-12 text-center text-stone-500 text-xs">
            কোনো শিক্ষার্থী পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-stone-100/70 border-b border-stone-200 text-stone-700 font-semibold">
                  <th className="p-3 text-center w-12">রোল</th>
                  <th className="p-3">শিক্ষার্থীর নাম</th>
                  <th className="p-3">সেমিস্টার ও শিক্ষাবর্ষ</th>
                  <th className="p-3 text-center">মোট ক্লাস</th>
                  <th className="p-3 text-center">উপস্থিত</th>
                  <th className="p-3 text-center">দেরি</th>
                  <th className="p-3 text-center">অনুপস্থিত</th>
                  <th className="p-3 text-right">উপস্থিতি হার</th>
                  <th className="p-3 text-center">যোগ্যতা স্থিতি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-stone-800">
                {reportData.map(({ student, stats }) => {
                  const isEligible = stats.attendancePercentage >= settings.min_attendance_threshold;
                  return (
                    <tr key={student.id} className="hover:bg-stone-50/80 transition-colors">
                      <td className="p-3 text-center font-bold text-stone-900">
                        {toBengaliNumber(student.roll_number)}
                      </td>
                      <td className="p-3 font-semibold text-stone-900">
                        <div>{student.full_name}</div>
                        <div className="text-[11px] text-stone-500 font-normal">
                          রেজি: {toBengaliNumber(student.reg_number)}
                        </div>
                      </td>
                      <td className="p-3 text-stone-600">
                        <div>{student.semester}</div>
                        <div className="text-[11px] text-stone-400">{student.session}</div>
                      </td>
                      <td className="p-3 text-center font-medium">
                        {toBengaliNumber(stats.totalClasses)}
                      </td>
                      <td className="p-3 text-center text-emerald-700 font-bold">
                        {toBengaliNumber(stats.presentCount)}
                      </td>
                      <td className="p-3 text-center text-amber-700 font-medium">
                        {toBengaliNumber(stats.lateCount)}
                      </td>
                      <td className="p-3 text-center text-rose-700 font-medium">
                        {toBengaliNumber(stats.absentCount)}
                      </td>
                      <td className="p-3 text-right">
                        <span className={`font-extrabold text-sm ${isEligible ? 'text-emerald-800' : 'text-rose-700'}`}>
                          {formatBengaliPercent(stats.attendancePercentage)}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {isEligible ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded text-[11px] border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>নিয়মিত</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-medium bg-rose-50 px-2 py-0.5 rounded text-[11px] border border-rose-200">
                            <AlertTriangle className="w-3 h-3" />
                            <span>অনিয়মিত</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

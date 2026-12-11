import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { AcademicSessionSelect } from '../shared/AcademicSessionSelect';

import { Course } from '../../types';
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

type AttendanceReportStudent = { id: string; full_name: string; roll_number?: string; reg_number?: string; session?: string; semester?: string };
type AttendanceReportRow = {
  student: AttendanceReportStudent;
  stats: {
    totalClasses: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    attendanceCredits: number;
    attendancePercentage: number | null;
  };
};

export const AttendanceReports: React.FC = () => {
  const [settings, setSettings] = useState({ id: '', late_credit_weight: 0.5, min_attendance_threshold: 75, department_name: 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ', head_of_department: 'বিভাগীয় প্রধান', contact_email: '', contact_phone: '', updated_at: new Date().toISOString() });
  const [courses, setCourses] = useState<Course[]>([]);
  const [reportData, setReportData] = useState<AttendanceReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedSession, setSelectedSession] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('সকল কোর্স');
  const [searchStudent, setSearchStudent] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadReport = async () => {
      if (!supabase) {
        setLoadError('Supabase সংযোগ পাওয়া যায়নি।');
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError('');
      const [courseResult, settingsResult] = await Promise.all([
        supabase.from('courses').select('*').order('code'),
        supabase.from('attendance_settings')
          .select('id,late_credit_weight,min_attendance_threshold,department_name,head_of_department,contact_email,contact_phone,updated_by,updated_at')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      const initialError = courseResult.error || settingsResult.error;
      if (initialError) {
        setLoadError('রিপোর্টের প্রাথমিক তথ্য লোড হয়নি: ' + initialError.message);
        setLoading(false);
        return;
      }
      if (!settingsResult.data) {
        setLoadError('উপস্থিতির নীতিমালা পাওয়া যায়নি।');
        setLoading(false);
        return;
      }

      const policy = {
        id: String(settingsResult.data.id),
        late_credit_weight: Number(settingsResult.data.late_credit_weight),
        min_attendance_threshold: Number(settingsResult.data.min_attendance_threshold),
        department_name: String(settingsResult.data.department_name || ''),
        head_of_department: String(settingsResult.data.head_of_department || ''),
        contact_email: String(settingsResult.data.contact_email || ''),
        contact_phone: String(settingsResult.data.contact_phone || ''),
        updated_at: String(settingsResult.data.updated_at),
      };
      const activeCourses: Course[] = (courseResult.data || [])
        .filter((row: any) => row.is_active !== false)
        .map((row: any) => ({
          id: String(row.id),
          code: String(row.code),
          title: String(row.title),
          semester: String(row.semester),
          credits: Number(row.credits ?? 4),
          is_active: row.is_active !== false,
        }));

      const rows: any[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.rpc('get_attendance_report', {
          p_session: selectedSession || null,
          p_year: selectedSemester || null,
          p_course_id: selectedCourse === 'সকল কোর্স' ? null : selectedCourse,
          p_search: searchStudent.trim() || null,
          p_limit: pageSize,
          p_offset: offset,
        });
        if (cancelled) return;
        if (error) {
          setLoadError('উপস্থিতি রিপোর্ট লোড হয়নি: ' + error.message);
          setLoading(false);
          return;
        }
        const pageRows = data || [];
        rows.push(...pageRows);
        if (pageRows.length < pageSize) break;
      }

      if (cancelled) return;
      setSettings(policy);
      setCourses(activeCourses);
      setReportData(rows.map((row: any) => ({
        student: {
          id: String(row.student_id),
          full_name: String(row.full_name || ''),
          roll_number: row.roll_number ? String(row.roll_number) : undefined,
          reg_number: row.reg_number ? String(row.reg_number) : undefined,
          session: row.session ? String(row.session) : undefined,
          semester: row.semester ? String(row.semester) : undefined,
        },
        stats: {
          totalClasses: Number(row.total_classes || 0),
          presentCount: Number(row.present_count || 0),
          lateCount: Number(row.late_count || 0),
          absentCount: Number(row.absent_count || 0),
          attendanceCredits: Number(row.attendance_credits || 0),
          attendancePercentage: row.attendance_percentage === null || row.attendance_percentage === undefined ? null : Number(row.attendance_percentage),
        },
      })));
      setLoading(false);
    };

    void loadReport();
    return () => { cancelled = true; };
  }, [selectedSemester, selectedSession, selectedCourse, searchStudent]);

  // CSV Export handler
  const handleExportCsv = () => {
    const headers = [
      'শিক্ষার্থীর নাম',
      'রোল নম্বর',
      'রেজিস্ট্রেশন নম্বর',
      'সেশন',
      'বর্ষ',
      'মোট ক্লাস',
      'উপস্থিত',
      'দেরি',
      'অনুপস্থিত',
      'অর্জিত ক্রেডিট',
      'উপস্থিতির শতকরা হার (%)',
      'অবস্থা',
    ];

    const rows = reportData.map(({ student, stats }) => {
      const statusLabel = stats.attendancePercentage === null
        ? 'ক্লাসের তথ্য নেই'
        : stats.attendancePercentage >= settings.min_attendance_threshold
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
        stats.attendancePercentage !== null ? `${stats.attendancePercentage.toFixed(1)}%` : '—',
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

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-800 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-900 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Excel / CSV ডাউনলোড</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-stone-100 px-4 py-2 text-center text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-200 cursor-pointer"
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
            <label className="block text-stone-600 font-medium mb-1">বর্ষ:</label>
            <select value={selectedSemester} onChange={(e) => setSelectedSemester(e.target.value)} className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white">
              <option value="">সকল বর্ষ</option>
              {['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'].map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>

          {/* Session */}
          <div>
            <label className="block text-stone-600 font-medium mb-1">সেশন:</label>
            <AcademicSessionSelect value={selectedSession} onChange={setSelectedSession} includeAll className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white" />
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
                  <th className="p-3">বর্ষ ও সেশন</th>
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
                  const hasAttendanceData = stats.attendancePercentage !== null;
                  const isEligible = stats.attendancePercentage !== null && stats.attendancePercentage >= settings.min_attendance_threshold;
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
                        <span className={`font-extrabold text-sm ${stats.attendancePercentage === null ? 'text-stone-500' : isEligible ? 'text-emerald-800' : 'text-rose-700'}`}>
                          {stats.attendancePercentage !== null ? formatBengaliPercent(stats.attendancePercentage) : '—'}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {!hasAttendanceData ? (
                          <span className="inline-flex items-center text-stone-600 font-medium bg-stone-100 px-2 py-0.5 rounded text-[11px] border border-stone-200">
                            ক্লাসের তথ্য নেই
                          </span>
                        ) : isEligible ? (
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

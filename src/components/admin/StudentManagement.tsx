import React, { useEffect, useState } from 'react';
import { useBackDismiss } from '../../hooks/useBackDismiss';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { AcademicSessionSelect } from '../shared/AcademicSessionSelect';
import { 
  toBengaliNumber, 
  getUserStatusLabel, 
  formatBengaliDate,
  formatBengaliPercent,
  generateGuardianWhatsAppLink,
  generateGuardianSMSLink,
} from '../../lib/utils/bengali';
import { exportToCsv } from '../../lib/utils/csv';
import { 
  Users, 
  Search, 
  Download, 
  Edit3, 
  CheckCircle2, 
  XCircle, 
  Phone, 
  MessageSquare, 
  Share2, 
  X, 
  Save, 
  FileText 
} from 'lucide-react';

export const StudentManagement: React.FC = () => {
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loadError, setLoadError] = useState('');
  const [attendanceStats, setAttendanceStats] = useState<Record<string, { attendancePercentage: number | null; absentCount: number; totalClasses: number }>>({});
  const [attendanceThreshold, setAttendanceThreshold] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadApprovedStudents = async () => {
      if (!supabase) {
        setLoadError('Supabase সংযোগ পাওয়া যায়নি।');
        return;
      }
      const { data, error } = await supabase
        .from('profiles')
        .select('id,full_name,roll_number,reg_number,session,batch,semester,department,email,phone,guardian_phone,address,role,status,created_at,updated_at')
        .eq('role', 'student')
        .neq('status', 'pending')
        .order('created_at', { ascending: false });

      if (cancelled) return;
      if (error) {
        setLoadError('অনুমোদিত শিক্ষার্থীদের তথ্য লোড হয়নি: ' + error.message);
        return;
      }

      const remoteStudents: UserProfile[] = (data || []).map((row: any) => ({
        id: String(row.id),
        full_name: String(row.full_name || ''),
        roll_number: row.roll_number ? String(row.roll_number) : undefined,
        reg_number: row.reg_number ? String(row.reg_number) : undefined,
        session: row.session ? String(row.session) : undefined,
        batch: row.batch ? String(row.batch) : undefined,
        semester: row.semester ? String(row.semester) : undefined,
        department: String(row.department || 'দর্শন বিভাগ'),
        email: String(row.email || ''),
        phone: row.phone ? String(row.phone) : undefined,
        guardian_phone: row.guardian_phone ? String(row.guardian_phone) : undefined,
        address: row.address ? String(row.address) : undefined,
        role: 'student',
        status: row.status === 'inactive' ? 'inactive' : 'active',
        is_verified: false,
        created_at: String(row.created_at || new Date().toISOString()),
        updated_at: String(row.updated_at || new Date().toISOString()),
      }));
      setStudents(remoteStudents);

      const [settingsResult, sessionsResult, recordsResult, offeringsResult] = await Promise.all([
        supabase.from('attendance_settings')
          .select('min_attendance_threshold,late_credit_weight')
          .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('attendance_sessions').select('id,semester,course_id,course_offering_id'),
        supabase.from('attendance_records').select('session_id,student_id,status'),
        supabase.from('course_offerings').select('id,academic_session_id,year,academic_sessions(session_name)'),
      ]);
      if (cancelled) return;
      if (settingsResult.error || sessionsResult.error || recordsResult.error || offeringsResult.error || !settingsResult.data) {
        setAttendanceStats({});
        return;
      }

      const threshold = Number(settingsResult.data.min_attendance_threshold);
      const lateWeight = Number(settingsResult.data.late_credit_weight);
      const offeringById = new Map<string, any>((offeringsResult.data || []).map((item: any): [string, any] => [String(item.id), item]));
      const sessions = (sessionsResult.data || []).map((session: any) => ({
        ...session,
        offering: session.course_offering_id ? offeringById.get(String(session.course_offering_id)) : null,
      }));
      const records = recordsResult.data || [];
      const summaries: Record<string, { attendancePercentage: number | null; absentCount: number; totalClasses: number }> = {};

      for (const student of remoteStudents) {
        const studentRecords = records.filter((record: any) => record.student_id === student.id);
        const recordedSessionIds = new Set(studentRecords.map((record: any) => String(record.session_id)));
        const applicableSessions = sessions.filter((session: any) => {
          const hasRecord = recordedSessionIds.has(String(session.id));
          if (!session.offering) return hasRecord;
          const yearLabel = ['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'][Number(session.offering.year) - 1];
          return hasRecord
            && String(session.offering.academic_sessions?.session_name || '') === String(student.session || '')
            && yearLabel === student.semester;
        });
        let presentCount = 0;
        let lateCount = 0;
        let absentCount = 0;
        for (const session of applicableSessions) {
          const record = studentRecords.find((item: any) => String(item.session_id) === String(session.id));
          if (record?.status === 'present') presentCount++;
          else if (record?.status === 'late') lateCount++;
          else absentCount++;
        }
        const totalClasses = applicableSessions.length;
        summaries[student.id] = {
          attendancePercentage: totalClasses > 0
            ? ((presentCount + lateCount * lateWeight) / totalClasses) * 100
            : null,
          absentCount,
          totalClasses,
        };
      }
      setAttendanceThreshold(Number.isFinite(threshold) ? threshold : null);
      setAttendanceStats(summaries);
    };

    void loadApprovedStudents();
    return () => { cancelled = true; };
  }, []);

  const [search, setSearch] = useState('');
  const [filterSession, setFilterSession] = useState('');
  const [filterSemester, setFilterSemester] = useState('');

  // Edit Modal
  const [editingStudent, setEditingStudent] = useState<UserProfile | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: '',
    roll_number: '',
    reg_number: '',
    session: '',
    batch: '',
    semester: '',
    phone: '',
    guardian_phone: '',
    status: 'active' as UserProfile['status'],
  });

  // Guardian contact modal
  const [guardianModalStudent, setGuardianModalStudent] = useState<UserProfile | null>(null);
  const closeEditModal = useBackDismiss(Boolean(editingStudent), () => setEditingStudent(null));
  const closeGuardianModal = useBackDismiss(Boolean(guardianModalStudent), () => setGuardianModalStudent(null));

  // Filter students
  const filtered = students.filter((s) => {
    if (filterSession && s.session !== filterSession) return false;
    if (filterSemester && s.semester !== filterSemester) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = s.full_name.toLowerCase().includes(q);
      const matchRoll = s.roll_number?.includes(q);
      const matchReg = s.reg_number?.includes(q);
      if (!matchName && !matchRoll && !matchReg) return false;
    }
    return true;
  });


  const handleOpenEdit = (student: UserProfile) => {
    setEditingStudent(student);
    setEditForm({
      full_name: student.full_name,
      roll_number: student.roll_number || '',
      reg_number: student.reg_number || '',
      session: student.session || '',
      batch: student.batch || '',
      semester: student.semester || '',
      phone: student.phone || '',
      guardian_phone: student.guardian_phone || '',
      status: student.status,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const updates = {
      full_name: editForm.full_name,
      roll_number: editForm.roll_number,
      reg_number: editForm.reg_number,
      session: editForm.session,
      batch: editForm.batch,
      semester: editForm.semester,
      phone: editForm.phone,
      guardian_phone: editForm.guardian_phone,
      status: editForm.status,
    };
    if (!supabase) {
      setLoadError('Supabase সংযোগ পাওয়া যায়নি। তথ্য সংরক্ষণ করা সম্ভব হয়নি।');
      return;
    }
    const { error } = await supabase.from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', editingStudent.id);
    if (error) {
      setLoadError('শিক্ষার্থীর তথ্য সংরক্ষণ হয়নি: ' + error.message);
      return;
    }
    setStudents((previous) => previous.map((student) => student.id === editingStudent.id ? { ...student, ...updates } : student));
    closeEditModal();
  };

  const handleToggleStatus = async (student: UserProfile) => {
    const nextStatus = student.status === 'active' ? 'inactive' : 'active';
    const confirmMsg = nextStatus === 'inactive'
      ? `আপনি কি ${student.full_name}-এর অ্যাকাউন্ট নিষ্ক্রিয় করতে চান?`
      : `আপনি কি ${student.full_name}-এর অ্যাকাউন্ট সক্রিয় করতে চান?`;

    if (confirm(confirmMsg)) {
      if (!supabase) {
        setLoadError('Supabase সংযোগ পাওয়া যায়নি। অ্যাকাউন্টের অবস্থা পরিবর্তন করা সম্ভব হয়নি।');
        return;
      }
      const { error } = await supabase.from('profiles')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', student.id);
      if (error) {
        setLoadError('অ্যাকাউন্টের অবস্থা পরিবর্তন হয়নি: ' + error.message);
        return;
      }
      setStudents((previous) => previous.map((item) => item.id === student.id ? { ...item, status: nextStatus } : item));
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'শিক্ষার্থীর নাম',
      'রোল নম্বর',
      'রেজিস্ট্রেশন নম্বর',
      'সেশন',
      'ব্যাচ',
      'বর্ষ',
      'ইমেইল',
      'মোবাইল নম্বর',
      'অভিভাবকের মোবাইল নম্বর',
      'স্ট্যাটাস',
    ];

    const rows = filtered.map((s) => [
      s.full_name,
      s.roll_number || '',
      s.reg_number || '',
      s.session || '',
      s.batch || '',
      s.semester || '',
      s.email,
      s.phone || '',
      s.guardian_phone || '',
      getUserStatusLabel(s.status),
    ]);

    exportToCsv(`MGC_Philosophy_Students_${new Date().toISOString().split('T')[0]}`, headers, rows);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-800" />
            <span>শিক্ষার্থী ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            দর্শন বিভাগের সকল বর্ষের শিক্ষার্থীদের তথ্য, অ্যাকাউন্টের স্থিতি ও অভিভাবক যোগাযোগ
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="py-2 px-3.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>শিক্ষার্থী তালিকা CSV ডাউনলোড</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, রোল অথবা রেজিস্ট্রেশন নম্বর দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
          />
        </div>

        <AcademicSessionSelect value={filterSession} onChange={setFilterSession} includeAll className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white" />
        <select value={filterSemester} onChange={(e) => setFilterSemester(e.target.value)} className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white">
          <option value="">সকল বর্ষ</option>
          {['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'].map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </div>

      {loadError && <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs">{loadError}</div>}

      {/* Students Table / Grid */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-stone-50 border-b border-stone-200 text-xs text-stone-600 flex justify-between items-center">
          <span>মোট শিক্ষার্থী: {toBengaliNumber(filtered.length)} জন</span>
          <span>দর্শন বিভাগ · মৌলভীবাজার সরকারি কলেজ</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center text-stone-500 text-xs">
            কোনো শিক্ষার্থী পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-stone-100/70 border-b border-stone-200 text-stone-700 font-semibold">
                  <th className="p-3 text-center w-12">রোল</th>
                  <th className="p-3">শিক্ষার্থীর বিবরণ</th>
                  <th className="p-3">বর্ষ ও সেশন</th>
                  <th className="p-3">যোগাযোগ</th>
                  <th className="p-3">অভিভাবকের নম্বর</th>
                  <th className="p-3 text-center">উপস্থিতি হার</th>
                  <th className="p-3 text-center">অ্যাকাউন্ট স্থিতি</th>
                  <th className="p-3 text-right">কার্যক্রম</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-stone-800">
                {filtered.map((student) => {
                  const stats = attendanceStats[student.id];
                  const percentage = stats?.attendancePercentage ?? null;
                  const isEligible = percentage !== null && attendanceThreshold !== null && percentage >= attendanceThreshold;

                  return (
                    <tr key={student.id} className="hover:bg-stone-50/80 transition-colors">
                      <td className="p-3 text-center font-bold text-stone-900">
                        {toBengaliNumber(student.roll_number)}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-stone-900">{student.full_name}</div>
                        <div className="text-[11px] text-stone-500">
                          রেজি: {toBengaliNumber(student.reg_number)} · {student.email}
                        </div>
                      </td>
                      <td className="p-3 text-stone-600">
                        <div>{student.semester}</div>
                        <div className="text-[11px] text-stone-400">
                          {student.session} ({student.batch})
                        </div>
                      </td>
                      <td className="p-3 text-stone-700">
                        {student.phone || 'দেওয়া নেই'}
                      </td>
                      <td className="p-3">
                        {student.guardian_phone ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-stone-800 font-medium">{student.guardian_phone}</span>
                            <button
                              type="button"
                              onClick={() => setGuardianModalStudent(student)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                              title="অভিভাবকের সাথে যোগাযোগ করুন"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-stone-400">সংরক্ষিত নেই</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {percentage === null ? (
                          <span className="text-stone-400">তথ্য নেই</span>
                        ) : (
                          <span className={`font-bold ${attendanceThreshold === null ? 'text-stone-700' : isEligible ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {formatBengaliPercent(percentage)}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(student)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                            student.status === 'active'
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-rose-50 hover:text-rose-700'
                              : 'text-stone-600 bg-stone-100 border-stone-200 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                          title="ক্লিক করে স্থিতি পরিবর্তন করুন"
                        >
                          {student.status === 'active' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>সক্রিয়</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              <span>নিষ্ক্রিয়</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(student)}
                          className="p-1.5 text-stone-600 hover:text-emerald-800 hover:bg-stone-100 rounded-md transition-colors"
                          title="শিক্ষার্থীর তথ্য সম্পাদনা"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full p-4 sm:p-6 border border-stone-200 my-2 sm:my-8 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-stone-900 font-serif-bn">
                শিক্ষার্থীর তথ্য সম্পাদনা
              </h3>
              <button
                type="button"
                onClick={() => closeEditModal()}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">শিক্ষার্থীর নাম:</label>
                  <input
                    type="text"
                    required
                    value={editForm.full_name}
                    onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">রোল নম্বর:</label>
                  <input
                    type="text"
                    required
                    value={editForm.roll_number}
                    onChange={(e) => setEditForm({ ...editForm, roll_number: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">রেজিস্ট্রেশন নম্বর:</label>
                  <input
                    type="text"
                    required
                    value={editForm.reg_number}
                    onChange={(e) => setEditForm({ ...editForm, reg_number: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">সেশন:</label>
                  <AcademicSessionSelect value={editForm.session} onChange={(value) => setEditForm({ ...editForm, session: value })} />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">ব্যাচ:</label>
                  <input
                    type="text"
                    value={editForm.batch}
                    onChange={(e) => setEditForm({ ...editForm, batch: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">বর্ষ:</label>
                  <select value={editForm.semester} onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })} className="w-full px-3 py-1.5 border border-stone-300 rounded-md bg-white">
                    <option value="">বর্ষ নির্বাচন করুন</option>
                    {['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'].map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">শিক্ষার্থীর মোবাইল:</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">অভিভাবকের মোবাইল:</label>
                  <input
                    type="text"
                    value={editForm.guardian_phone}
                    onChange={(e) => setEditForm({ ...editForm, guardian_phone: e.target.value })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">অ্যাকাউন্ট স্ট্যাটাস:</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-md bg-white"
                  >
                    <option value="active">সক্রিয় (Active)</option>
                    <option value="inactive">নিষ্ক্রিয় (Inactive)</option>
                    <option value="pending">অনুমোদনাধীন (Pending)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => closeEditModal()}
                  className="px-3 py-1.5 border border-stone-300 rounded-md bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Guardian Communication Modal for Admin */}
      {guardianModalStudent && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-4 sm:p-6 border border-stone-200 my-2 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2 text-stone-900 font-bold font-serif-bn text-base">
                <Share2 className="w-5 h-5 text-emerald-800" />
                <h3>অভিভাবকের সাথে যোগাযোগ (বিভাগীয় প্রশাসন)</h3>
              </div>
              <button
                type="button"
                onClick={() => closeGuardianModal()}
                className="p-1 text-stone-400 hover:text-stone-600 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const stats = attendanceStats[guardianModalStudent.id] || { attendancePercentage: null, absentCount: 0, totalClasses: 0 };
              return (
                <div className="space-y-4 text-xs">
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-stone-500">শিক্ষার্থীর নাম:</span>
                      <span className="font-bold text-stone-900">{guardianModalStudent.full_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">শ্রেণি রোল:</span>
                      <span className="font-semibold">{toBengaliNumber(guardianModalStudent.roll_number)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">অভিভাবকের মোবাইল:</span>
                      <span className="font-semibold text-stone-900">{guardianModalStudent.guardian_phone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">বর্তমান উপস্থিতি:</span>
                      <span className="font-bold text-stone-800">
                        {stats.attendancePercentage === null ? 'তথ্য নেই' : formatBengaliPercent(stats.attendancePercentage)}
                      </span>
                    </div>
                  </div>

                  <p className="text-stone-600 leading-relaxed">
                    নিচের যে কোনো বাটনে চাপ দিয়ে বার্তা পাঠানো যাবে। আপনার ডিভাইসের WhatsApp অথবা SMS অ্যাপ্লিকেশন স্বয়ংক্রিয়ভাবে প্রি-ফিল্ড বার্তা সহ খুলে যাবে।
                  </p>

                  {stats.attendancePercentage === null ? (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                      উপস্থিতির নির্ভরযোগ্য তথ্য পাওয়া যায়নি। তথ্য ছাড়া অভিভাবককে উপস্থিতির হার পাঠানো হবে না।
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <a
                        href={generateGuardianWhatsAppLink({
                          guardianPhone: guardianModalStudent.guardian_phone || '',
                          studentName: guardianModalStudent.full_name,
                          rollNumber: guardianModalStudent.roll_number || '',
                          attendancePercent: stats.attendancePercentage,
                          recentAbsentCount: stats.absentCount,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>হোয়াটসঅ্যাপে নোটিফিকেশন</span>
                      </a>
  
                      <a
                        href={generateGuardianSMSLink({
                          guardianPhone: guardianModalStudent.guardian_phone || '',
                          studentName: guardianModalStudent.full_name,
                          rollNumber: guardianModalStudent.roll_number || '',
                          attendancePercent: stats.attendancePercentage,
                        })}
                        className="py-2.5 px-4 bg-stone-800 hover:bg-stone-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                        <span>সরাসরি SMS পাঠান</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

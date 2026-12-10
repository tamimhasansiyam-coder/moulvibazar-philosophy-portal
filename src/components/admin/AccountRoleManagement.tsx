import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import type { UserProfile, UserRole, UserStatus } from '../../types';
import { Search, ShieldCheck, RefreshCw, Save, AlertCircle, CheckCircle2, XCircle } from 'lucide-react';

interface AccountRow {
  id: string;
  full_name: string;
  email: string;
  roll_number: string | null;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

interface TeacherApplicationRow {
  user_id: string;
  designation: string;
  academic_qualification: string;
  phone: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface AccountRoleManagementProps {
  currentUser: UserProfile;
}

const roleLabels: Record<UserRole, string> = {
  student: 'শিক্ষার্থী',
  teacher: 'শিক্ষক',
  department_admin: 'বিভাগীয় প্রধান (Department Admin)',
  super_admin: 'সুপার অ্যাডমিন',
  admin: 'পুরোনো অ্যাডমিন',
};

const statusLabels: Record<UserStatus, string> = {
  active: 'সক্রিয়',
  pending: 'অনুমোদনাধীন',
  inactive: 'নিষ্ক্রিয়',
};

export const AccountRoleManagement: React.FC<AccountRoleManagementProps> = ({ currentUser }) => {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [teacherApplications, setTeacherApplications] = useState<TeacherApplicationRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { role: UserRole; status: UserStatus }>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAccounts = useCallback(async () => {
    if (!supabase) {
      setError('Supabase সংযোগ পাওয়া যায়নি।');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const [accountsResult, applicationsResult] = await Promise.all([
      supabase.from('profiles')
        .select('id,full_name,email,roll_number,role,status,created_at')
        .order('created_at', { ascending: false }),
      supabase.from('teacher_applications')
        .select('user_id,designation,academic_qualification,phone,status'),
    ]);
    if (accountsResult.error) {
      setError('অ্যাকাউন্ট তালিকা লোড হয়নি: ' + accountsResult.error.message);
    } else {
      const rows = ((accountsResult.data || []) as AccountRow[]).filter((row) => row.role !== 'super_admin');
      setAccounts(rows);
      setDrafts(Object.fromEntries(rows.map((row) => [row.id, { role: row.role, status: row.status }])));
      setTeacherApplications(applicationsResult.error ? [] : (applicationsResult.data || []) as TeacherApplicationRow[]);
      if (applicationsResult.error && !applicationsResult.error.message.toLowerCase().includes('does not exist')) {
        setError('শিক্ষক আবেদনের তথ্য লোড হয়নি: ' + applicationsResult.error.message);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadAccounts(); }, [loadAccounts]);

  const pendingAccounts = useMemo(() => accounts.filter((account) => account.status === 'pending' && (account.role === 'student' || account.role === 'teacher')), [accounts]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const manageable = accounts.filter((account) => account.status !== 'pending');
    if (!term) return manageable;
    return manageable.filter((account) =>
      account.full_name.toLowerCase().includes(term) ||
      account.email.toLowerCase().includes(term) ||
      (account.roll_number || '').toLowerCase().includes(term)
    );
  }, [accounts, search]);

  const saveAccount = async (account: AccountRow) => {
    const draft = drafts[account.id];
    if (!draft || account.id === currentUser.id) return;
    if (!supabase) {
      setError('Supabase সংযোগ পাওয়া যায়নি।');
      return;
    }
    if ((draft.role === 'department_admin' || draft.role === 'super_admin') && draft.role !== account.role) {
      const label = draft.role === 'super_admin' ? 'Super Admin' : 'Department Admin';
      if (!window.confirm('এই অ্যাকাউন্টকে ' + label + ' হিসেবে নিয়োগ দিতে চান? এই সিদ্ধান্তে উচ্চমাত্রার প্রশাসনিক ক্ষমতা দেওয়া হবে।')) return;
    }

    const application = teacherApplications.find((item) => item.user_id === account.id);
    if (application?.status === 'pending' && draft.role === 'teacher' && draft.status === 'active') {
      if (!window.confirm('এই শিক্ষক আবেদন অনুমোদন করবেন? অনুমোদনের পর অ্যাকাউন্ট সক্রিয় হবে এবং শিক্ষক তালিকায় যুক্ত হবে।')) return;
    }

    setSavingId(account.id);
    setError('');
    setNotice('');
    const { data: updatedAccount, error: updateError } = await supabase
      .from('profiles')
      .update({ role: draft.role, status: draft.status, updated_at: new Date().toISOString() })
      .eq('id', account.id)
      .select('id,role,status')
      .maybeSingle();
    setSavingId('');
    if (updateError) {
      setError('পরিবর্তন সংরক্ষণ হয়নি: ' + updateError.message);
      return;
    }
    if (!updatedAccount) {
      setError('কোনো অ্যাকাউন্ট আপডেট হয়নি। আপনার অনুমতি বা অ্যাকাউন্টের বর্তমান অবস্থা যাচাই করুন।');
      return;
    }
    setNotice(account.full_name + ' — ভূমিকা ও অ্যাকাউন্টের অবস্থা সংরক্ষিত হয়েছে।');
    await loadAccounts();
  };

  const decideApplication = async (account: AccountRow, decision: 'accept' | 'reject') => {
    if (!supabase || account.id === currentUser.id) return;
    const accepted = decision === 'accept';
    const prompt = accepted
      ? account.full_name + '-এর অ্যাকাউন্ট অনুমোদন করে সক্রিয় করবেন?'
      : account.full_name + '-এর আবেদন প্রত্যাখ্যান করবেন?';
    if (!window.confirm(prompt)) return;

    setSavingId(account.id);
    setError('');
    setNotice('');
    const { data: updatedAccount, error: updateError } = await supabase
      .from('profiles')
      .update({ status: accepted ? 'active' : 'inactive', updated_at: new Date().toISOString() })
      .eq('id', account.id)
      .eq('status', 'pending')
      .select('id,status')
      .maybeSingle();
    setSavingId('');
    if (updateError) {
      setError('সিদ্ধান্ত সংরক্ষণ হয়নি: ' + updateError.message);
      return;
    }
    if (!updatedAccount) {
      setError('আবেদনের অবস্থা পরিবর্তিত হয়নি। অ্যাকাউন্টটি আগে থেকেই প্রক্রিয়াকৃত হতে পারে; তালিকা রিফ্রেশ করুন।');
      await loadAccounts();
      return;
    }
    setNotice(account.full_name + (accepted ? ' — আবেদন গ্রহণ করা হয়েছে।' : ' — আবেদন প্রত্যাখ্যান করা হয়েছে।'));
    await loadAccounts();
  };


  const renderAccountSection = (title: string, sectionAccounts: AccountRow[]) => (
    <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
      <div className="p-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
        <h2 className="font-bold text-sm text-stone-900">{title}</h2>
        <span className="text-xs font-semibold rounded-full bg-stone-200 text-stone-700 px-2.5 py-1">{sectionAccounts.length}টি</span>
      </div>
      {loading ? (
        <div className="p-8 text-center text-sm text-stone-500">অ্যাকাউন্ট লোড হচ্ছে...</div>
      ) : sectionAccounts.length === 0 ? (
        <div className="p-8 text-center text-sm text-stone-500">এই বিভাগে কোনো অনুমোদিত অ্যাকাউন্ট নেই।</div>
      ) : (
        <div className="divide-y divide-stone-200">
          {sectionAccounts.map((account) => {
            const draft = drafts[account.id] || { role: account.role, status: account.status };
            const isSelf = account.id === currentUser.id;
            const isProtectedAdmin = currentUser.role !== 'super_admin' && (account.role === 'department_admin' || account.role === 'super_admin');
            const changed = draft.role !== account.role || draft.status !== account.status;
            return (
              <div key={account.id} className="p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_150px_160px_auto] gap-3 items-center">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-stone-900">{account.full_name || 'নাম দেওয়া নেই'} {isSelf && <span className="text-[10px] text-emerald-700">(আপনি)</span>}</div>
                  <div className="text-xs text-stone-500 break-all">{account.email}</div>
                  {account.roll_number && <div className="text-[11px] text-stone-400">রোল: {account.roll_number}</div>}
                  {teacherApplications.find((application) => application.user_id === account.id) && (() => {
                    const application = teacherApplications.find((item) => item.user_id === account.id)!;
                    return <div className="mt-1 text-[11px] text-stone-500">
                      শিক্ষক আবেদন: {application.designation} · {application.academic_qualification} · {application.phone}
                      <span className="ml-1 text-amber-700">({application.status === 'pending' ? 'অনুমোদনের অপেক্ষায়' : application.status === 'approved' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'})</span>
                    </div>;
                  })()}
                </div>
                <label className="text-xs text-stone-600 space-y-1">
                  <span className="block">ভূমিকা</span>
                  <select disabled={isSelf || isProtectedAdmin || savingId === account.id} value={draft.role}
                    onChange={(event) => setDrafts((previous) => ({ ...previous, [account.id]: { ...draft, role: event.target.value as UserRole } }))}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-800">
                    {(account.role === 'teacher' || account.role === 'department_admin' || teacherApplications.some((item) => item.user_id === account.id)
                      ? (['teacher', ...(currentUser.role === 'super_admin' && (account.role === 'teacher' || account.role === 'department_admin') && account.status === 'active' ? ['department_admin'] : [])] as UserRole[])
                      : (['student'] as UserRole[])
                    ).map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
                  </select>
                </label>
                <label className="text-xs text-stone-600 space-y-1">
                  <span className="block">অ্যাকাউন্ট অবস্থা</span>
                  <select disabled={isSelf || isProtectedAdmin || savingId === account.id} value={draft.status}
                    onChange={(event) => setDrafts((previous) => ({ ...previous, [account.id]: { ...draft, status: event.target.value as UserStatus } }))}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-800">
                    {(['pending', 'active', 'inactive'] as UserStatus[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </label>
                <button type="button" disabled={isSelf || isProtectedAdmin || !changed || savingId === account.id} onClick={() => void saveAccount(account)}
                  className="px-3 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40">
                  <Save className="w-3.5 h-3.5" /> {savingId === account.id ? 'সংরক্ষণ...' : 'সংরক্ষণ'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-800" />
            <span>অ্যাকাউন্ট ও ভূমিকা ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">শিক্ষার্থী ও শিক্ষকের অ্যাকাউন্ট অনুমোদন এবং অ্যাকাউন্টের অবস্থা পরিচালনা করুন। শিক্ষকের পদবি আলাদাভাবে শিক্ষক ব্যবস্থাপনায় নির্ধারিত হয়।</p>
        </div>
        <button type="button" onClick={() => void loadAccounts()} disabled={loading}
          className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50">
          <RefreshCw className="w-4 h-4" /> রিফ্রেশ
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{notice}</div>}

      <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <div className="p-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-sm text-stone-900">অনুমোদনের অপেক্ষায়</h2>
            <p className="text-xs text-stone-500 mt-1">শুধু নতুন শিক্ষার্থী ও শিক্ষকের আবেদন এখানে থাকবে। সিদ্ধান্তের পর আবেদনটি এই তালিকা থেকে সরে যাবে।</p>
          </div>
          <span className="text-xs font-semibold rounded-full bg-amber-100 text-amber-800 px-2.5 py-1">{pendingAccounts.length}টি</span>
        </div>
        {loading ? (
          <div className="p-6 text-center text-sm text-stone-500">আবেদন লোড হচ্ছে...</div>
        ) : pendingAccounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">নতুন কোনো আবেদন অপেক্ষমাণ নেই।</div>
        ) : (
          <div className="divide-y divide-stone-200">
            {pendingAccounts.map((account) => {
              const application = teacherApplications.find((item) => item.user_id === account.id);
              return (
                <div key={account.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-stone-900">{account.full_name || 'নাম দেওয়া নেই'} <span className="ml-1 text-[10px] font-semibold text-amber-700">{account.role === 'teacher' ? 'শিক্ষক' : 'শিক্ষার্থী'}</span></div>
                    <div className="text-xs text-stone-500 break-all">{account.email}</div>
                    {account.roll_number && <div className="text-[11px] text-stone-400">রোল: {account.roll_number}</div>}
                    {application && <div className="text-[11px] text-stone-500 mt-1">{application.designation} · {application.academic_qualification} · {application.phone}</div>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button type="button" disabled={savingId === account.id} onClick={() => void decideApplication(account, 'accept')} className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50">
                      <CheckCircle2 className="w-4 h-4" /> {savingId === account.id ? 'অপেক্ষা...' : 'Accept'}
                    </button>
                    <button type="button" disabled={savingId === account.id} onClick={() => void decideApplication(account, 'reject')} className="px-4 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50">
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="bg-white p-3 rounded-xl border border-stone-200 flex items-center gap-2">
        <Search className="w-4 h-4 text-stone-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="নাম, ইমেইল বা রোল নম্বর দিয়ে খুঁজুন..."
          className="w-full text-sm outline-none bg-transparent" />
      </div>

      {renderAccountSection('শিক্ষক', filtered.filter((account) => account.role === 'teacher' || account.role === 'department_admin'))}
      {renderAccountSection('শিক্ষার্থী', filtered.filter((account) => account.role === 'student'))}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import type { UserProfile, UserRole, UserStatus } from '../../types';
import { Search, ShieldCheck, RefreshCw, Save, AlertCircle, CheckCircle2 } from 'lucide-react';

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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return accounts;
    return accounts.filter((account) =>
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
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ role: draft.role, status: draft.status, updated_at: new Date().toISOString() })
      .eq('id', account.id);
    setSavingId('');
    if (updateError) {
      setError('পরিবর্তন সংরক্ষণ হয়নি: ' + updateError.message);
      return;
    }
    setNotice(account.full_name + ' — ভূমিকা ও অ্যাকাউন্টের অবস্থা সংরক্ষিত হয়েছে।');
    await loadAccounts();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-800" />
            <span>অ্যাকাউন্ট ও ভূমিকা ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">শিক্ষার্থী ও শিক্ষকের অ্যাকাউন্ট অনুমোদন করুন। Super Admin এখান থেকে বিভাগীয় প্রধান নিয়োগ করতে পারবেন; শিক্ষকের পদবি আলাদাভাবে শিক্ষক ব্যবস্থাপনায় নির্ধারিত হয়।</p>
        </div>
        <button type="button" onClick={() => void loadAccounts()} disabled={loading}
          className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50">
          <RefreshCw className="w-4 h-4" /> রিফ্রেশ
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{notice}</div>}

      <div className="bg-white p-3 rounded-xl border border-stone-200 flex items-center gap-2">
        <Search className="w-4 h-4 text-stone-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="নাম, ইমেইল বা রোল নম্বর দিয়ে খুঁজুন..."
          className="w-full text-sm outline-none bg-transparent" />
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <div className="p-4 bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
          মোট অ্যাকাউন্ট: {filtered.length} · নিজের ভূমিকা পরিবর্তন করা যাবে না। Department Admin উচ্চতর প্রশাসনিক অ্যাকাউন্ট পরিবর্তন করতে পারবেন না।
        </div>
        {loading ? (
          <div className="p-10 text-center text-sm text-stone-500">অ্যাকাউন্ট তালিকা লোড হচ্ছে...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-stone-500">কোনো অ্যাকাউন্ট পাওয়া যায়নি।</div>
        ) : (
          <div className="divide-y divide-stone-200">
            {filtered.map((account) => {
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
                      {(['student', ...((account.role === 'teacher' || teacherApplications.some((item) => item.user_id === account.id)) ? ['teacher'] : []), ...(currentUser.role === 'super_admin' ? [...(['teacher', 'department_admin'].includes(account.role) ? ['department_admin'] : []), ...(account.role === 'super_admin' ? ['super_admin'] : [])] : [])] as UserRole[]).map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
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
      </div>
    </div>
  );
};

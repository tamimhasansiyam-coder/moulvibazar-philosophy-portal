import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { Users, Plus, Save, Pencil, UserX, UserCheck, AlertCircle, CheckCircle2, Crown } from 'lucide-react';

type Teacher = {
  id: string;
  full_name: string;
  designation: string;
  academic_qualification: string;
  email: string | null;
  phone: string | null;
  photo_url: string | null;
  bio: string | null;
  is_active: boolean;
  display_order: number;
};

const emptyForm = {
  full_name: '',
  designation: '',
  academic_qualification: '',
  email: '',
  phone: '',
  photo_url: '',
  bio: '',
  display_order: 0,
};

export const TeacherManagement: React.FC<{ currentUser: UserProfile }> = ({ currentUser }) => {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [headId, setHeadId] = useState('');
  const [settingsId, setSettingsId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error'; text: string} | null>(null);

  const load = async () => {
    if (!supabase) {
      setMessage({type: 'error', text: 'Supabase সংযোগ পাওয়া যায়নি।'});
      return;
    }
    const [{ data, error }, { data: settings, error: settingsError }] = await Promise.all([
      supabase.from('teachers').select('*').order('display_order').order('full_name'),
      supabase.from('attendance_settings').select('id,head_teacher_id,head_of_department').limit(1).maybeSingle(),
    ]);
    if (error) setMessage({type: 'error', text: 'শিক্ষক তালিকা লোড হয়নি: ' + error.message});
    else setTeachers((data || []) as Teacher[]);
    if (settingsError) setMessage({type: 'error', text: 'বিভাগীয় সেটিংস লোড হয়নি: ' + settingsError.message});
    if (settings) {
      setSettingsId(settings.id);
      setHeadId(settings.head_teacher_id || '');
    }
  };

  useEffect(() => { void load(); }, []);

  const notify = (type: 'success' | 'error', text: string) => setMessage({type, text});

  const saveTeacher = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !['admin', 'department_admin', 'super_admin'].includes(currentUser.role)) return;
    if (!form.full_name.trim()) return notify('error', 'শিক্ষকের নাম লিখুন।');
    setBusy(true);
    const payload = {
      ...form,
      full_name: form.full_name.trim(),
      designation: form.designation.trim(),
      academic_qualification: form.academic_qualification.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      photo_url: form.photo_url.trim() || null,
      bio: form.bio.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await supabase.from('teachers').update(payload).eq('id', editingId)
      : await supabase.from('teachers').insert(payload);
    setBusy(false);
    if (result.error) return notify('error', 'সংরক্ষণ হয়নি: ' + result.error.message);
    setForm(emptyForm);
    setEditingId('');
    notify('success', 'শিক্ষকের তথ্য সংরক্ষিত হয়েছে।');
    await load();
  };

  const editTeacher = (teacher: Teacher) => {
    setEditingId(teacher.id);
    setForm({
      full_name: teacher.full_name,
      designation: teacher.designation || '',
      academic_qualification: teacher.academic_qualification || '',
      email: teacher.email || '',
      phone: teacher.phone || '',
      photo_url: teacher.photo_url || '',
      bio: teacher.bio || '',
      display_order: teacher.display_order || 0,
    });
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleTeacher = async (teacher: Teacher) => {
    if (!supabase) return;
    const { error } = await supabase.from('teachers').update({
      is_active: !teacher.is_active,
      updated_at: new Date().toISOString(),
    }).eq('id', teacher.id);
    if (error) notify('error', 'অবস্থা পরিবর্তন হয়নি: ' + error.message);
    else { notify('success', teacher.is_active ? 'শিক্ষককে নিষ্ক্রিয় করা হয়েছে।' : 'শিক্ষককে সক্রিয় করা হয়েছে।'); await load(); }
  };

  const saveHead = async () => {
    if (!supabase || !settingsId) return notify('error', 'বিভাগীয় সেটিংসের রেকর্ড পাওয়া যায়নি।');
    const selected = teachers.find((teacher) => teacher.id === headId);
    if (!selected) return notify('error', 'একজন সক্রিয় বিভাগীয় প্রধান নির্বাচন করুন।');
    const { error } = await supabase.from('attendance_settings')
      .update({ head_teacher_id: selected.id, head_of_department: selected.full_name, updated_at: new Date().toISOString() })
      .eq('id', settingsId);
    if (error) notify('error', 'বিভাগীয় প্রধান সংরক্ষণ হয়নি: ' + error.message);
    else notify('success', 'বিভাগীয় প্রধানের নাম সংরক্ষিত হয়েছে।');
  };

  const teacherCountBn = String(teachers.length).replace(/[0-9]/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2"><Users className="w-6 h-6 text-emerald-800" /> শিক্ষক ও বিভাগীয় প্রধান ব্যবস্থাপনা</h1>
        <p className="text-xs text-stone-500 mt-1">শিক্ষকদের নাম, পদবি ও পরিচিতি পরিচালনা করুন। পদবি (যেমন প্রভাষক বা সহকারী অধ্যাপক) কোনো অ্যাকাউন্টের ভূমিকা বা প্রশাসনিক অনুমতি পরিবর্তন করে না। নিষ্ক্রিয় করলে পুরোনো রেকর্ড মুছে যাবে না।</p>
      </div>
      {message && <div className={`p-3 rounded-lg text-xs flex gap-2 items-center ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{message.type === 'success' ? <CheckCircle2 className="w-4 h-4"/> : <AlertCircle className="w-4 h-4"/>}{message.text}</div>}

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <h2 className="font-bold text-stone-900">{editingId ? 'শিক্ষকের তথ্য সম্পাদনা' : 'নতুন শিক্ষক যোগ করুন'}</h2>
        <form onSubmit={saveTeacher} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">শিক্ষকের পূর্ণ নাম<input required value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">পদবি<input value={form.designation} onChange={e=>setForm({...form,designation:e.target.value})} className="w-full border rounded-lg p-2" placeholder="সহকারী অধ্যাপক"/></label>
          <label className="space-y-1">শিক্ষাগত যোগ্যতা<input value={form.academic_qualification} onChange={e=>setForm({...form,academic_qualification:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ইমেইল<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">মোবাইল<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ছবির URL<input type="url" value={form.photo_url} onChange={e=>setForm({...form,photo_url:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ক্রম<input type="number" value={form.display_order} onChange={e=>setForm({...form,display_order:Number(e.target.value)})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1 sm:col-span-2">সংক্ষিপ্ত পরিচিতি<textarea value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} className="w-full border rounded-lg p-2" rows={2}/></label>
          <div className="sm:col-span-2 flex items-center justify-center gap-2">
            <button disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-900 disabled:opacity-50"><Save className="w-4 h-4"/>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
            {editingId && <button type="button" onClick={()=>{setEditingId('');setForm(emptyForm);}} className="px-4 py-2 border rounded-lg">বাতিল</button>}
          </div>
        </form>
      </section>

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="font-bold text-stone-900 flex items-center gap-2"><Crown className="w-4 h-4 text-amber-600"/> বিভাগীয় প্রধানের প্রকাশিত পরিচিতি</h2>
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={headId} onChange={e=>setHeadId(e.target.value)} className="flex-1 border rounded-lg p-2 text-xs">
            <option value="">শিক্ষক নির্বাচন করুন</option>
            {teachers.filter(t=>t.is_active).map(t=><option key={t.id} value={t.id}>{t.full_name} — {t.designation}</option>)}
          </select>
          <button type="button" onClick={saveHead} className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-semibold">বিভাগীয় প্রধান সংরক্ষণ</button>
        </div>
        <p className="text-[11px] text-stone-500">এখানে ওয়েবসাইটে প্রদর্শিত বিভাগীয় প্রধানের নাম নির্ধারণ করুন। এই পরিচিতি নির্বাচন করলে সংশ্লিষ্ট শিক্ষকের অ্যাকাউন্ট বা প্রশাসনিক অনুমতি পরিবর্তিত হবে না।</p>
      </section>

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="font-bold text-stone-900">শিক্ষক তালিকা ({teacherCountBn})</h2>
        {teachers.length === 0 && <p className="text-xs text-stone-500">এখনো কোনো শিক্ষক যোগ করা হয়নি।</p>}
        {teachers.map((teacher) => (
          <article key={teacher.id} className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-stone-700 dark:bg-stone-900">
            <div className="flex min-w-0 items-start gap-3">
              {teacher.photo_url ? (
                <img src={teacher.photo_url} alt={teacher.full_name} loading="lazy" className="h-14 w-14 shrink-0 rounded-2xl border border-stone-200 object-cover dark:border-stone-700" />
              ) : (
                <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                  <Users className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="break-words font-serif-bn text-sm font-bold text-stone-900 dark:text-white">{teacher.full_name}</div>
                <div className="text-xs leading-5 text-stone-600 dark:text-stone-300">{teacher.designation || 'পদবি উল্লেখ নেই'} · {teacher.academic_qualification || 'যোগ্যতা উল্লেখ নেই'}</div>
                {teacher.bio && <p className="line-clamp-2 text-xs leading-5 text-stone-500 dark:text-stone-400">{teacher.bio}</p>}
                <div className="break-all text-[11px] leading-5 text-stone-500 dark:text-stone-400">
                  {teacher.email && <span>{teacher.email}</span>}
                  {teacher.email && teacher.phone && <span aria-hidden="true"> · </span>}
                  {teacher.phone && <span>{teacher.phone}</span>}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-stone-100 pt-3 sm:border-0 sm:pt-0 dark:border-stone-700">
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${teacher.is_active ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'}`}>
                {teacher.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
              </span>
              <button type="button" onClick={() => editTeacher(teacher)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-emerald-950/50" aria-label={`${teacher.full_name} সম্পাদনা`}>
                <Pencil className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => toggleTeacher(teacher)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-emerald-950/50" aria-label={teacher.is_active ? `${teacher.full_name} নিষ্ক্রিয় করুন` : `${teacher.full_name} সক্রিয় করুন`}>
                {teacher.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};

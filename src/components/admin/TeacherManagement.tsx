import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { Users, Plus, Save, Pencil, UserX, UserCheck, AlertCircle, CheckCircle2, Crown, UserRoundPlus } from 'lucide-react';

type Teacher = {
  id: string;
  profile_id: string | null;
  full_name: string;
  designation: string;
  academic_qualification: string;
  email: string | null;
  phone: string | null;
  photo_url: string | null;
  bio: string | null;
  is_active: boolean;
  display_order: number;
  is_private: boolean;
};

type RegisteredTeacher = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  designation: string;
  academic_qualification: string;
  is_private: boolean;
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
  const [registeredTeachers, setRegisteredTeachers] = useState<RegisteredTeacher[]>([]);
  const [selectedRegisteredId, setSelectedRegisteredId] = useState('');
  const [headId, setHeadId] = useState('');
  const [settingsId, setSettingsId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error'; text: string} | null>(null);

  const load = async () => {
    if (!supabase) {
      setMessage({type: 'error', text: 'Supabase সংযোগ পাওয়া যায়নি।'});
      return;
    }
    const [{ data, error }, { data: settings, error: settingsError }, { data: profiles, error: profilesError }, { data: applications, error: applicationsError }] = await Promise.all([
      supabase.from('teachers').select('id,profile_id,full_name,designation,academic_qualification,email,phone,photo_url,bio,is_active,display_order,is_private').order('display_order').order('full_name'),
      supabase.from('attendance_settings').select('id,head_teacher_id,head_of_department').limit(1).maybeSingle(),
      supabase.from('profiles').select('id,full_name,email,phone').eq('role', 'teacher').eq('status', 'active').order('full_name'),
      supabase.from('teacher_applications').select('user_id,designation,academic_qualification,phone,is_private'),
    ]);

    if (error) setMessage({type: 'error', text: 'শিক্ষক তালিকা লোড হয়নি: ' + error.message});
    else setTeachers((data || []) as Teacher[]);

    if (settingsError) setMessage({type: 'error', text: 'বিভাগীয় সেটিংস লোড হয়নি: ' + settingsError.message});
    if (settings) {
      setSettingsId(settings.id);
      setHeadId(settings.head_teacher_id || '');
    }

    if (profilesError || applicationsError) {
      setMessage({type: 'error', text: 'নিবন্ধিত শিক্ষকের তথ্য লোড হয়নি: ' + (profilesError?.message || applicationsError?.message)});
    } else {
      const applicationByUser = new Map((applications || []).map((item: any) => [item.user_id, item]));
      const linkedIds = new Set((data || []).map((item: any) => item.profile_id).filter(Boolean));
      setRegisteredTeachers((profiles || [])
        .filter((profile: any) => !linkedIds.has(profile.id))
        .map((profile: any) => {
          const application: any = applicationByUser.get(profile.id);
          return {
            id: profile.id,
            full_name: profile.full_name,
            email: profile.email,
            phone: profile.phone || application?.phone || null,
            designation: application?.designation || '',
            academic_qualification: application?.academic_qualification || '',
            is_private: application?.is_private ?? false,
          };
        }));
    }
  };

  useEffect(() => { void load(); }, []);

  const notify = (type: 'success' | 'error', text: string) => setMessage({type, text});

  const addRegisteredTeacher = async () => {
    if (!supabase || busy || !selectedRegisteredId) return;
    const selected = registeredTeachers.find((item) => item.id === selectedRegisteredId);
    if (!selected) return notify('error', 'একজন অনুমোদিত শিক্ষক নির্বাচন করুন।');
    setBusy(true);
    const { error } = await supabase.from('teachers').insert({
      profile_id: selected.id,
      full_name: selected.full_name,
      designation: selected.designation,
      academic_qualification: selected.academic_qualification,
      email: selected.email,
      phone: selected.phone,
      is_private: selected.is_private,
      is_active: true,
      display_order: teachers.length,
    });
    setBusy(false);
    if (error) return notify('error', 'শিক্ষক তালিকায় যুক্ত করা যায়নি: ' + error.message);
    setSelectedRegisteredId('');
    notify('success', 'নিবন্ধিত শিক্ষকের তথ্য অ্যাকাউন্ট থেকে নিয়ে শিক্ষক তালিকায় যুক্ত করা হয়েছে।');
    await load();
  };

  const saveTeacher = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || busy || !['admin', 'department_admin', 'super_admin'].includes(currentUser.role)) return;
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
      // Keep the existing profile_id link when editing a registered teacher.
      // Only account-free manual entries should be inserted with profile_id = NULL.
      ? await supabase.from('teachers').update(payload).eq('id', editingId)
      : await supabase.from('teachers').insert({ ...payload, profile_id: null });
    setBusy(false);
    if (result.error) return notify('error', 'সংরক্ষণ হয়নি: ' + result.error.message);
    setForm(emptyForm);
    setEditingId('');
    setShowManualForm(false);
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
    setShowManualForm(true);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleTeacher = async (teacher: Teacher) => {
    if (!supabase || busy) return;
    setBusy(true);
    const { error } = await supabase.from('teachers').update({
      is_active: !teacher.is_active,
      updated_at: new Date().toISOString(),
    }).eq('id', teacher.id);
    setBusy(false);
    if (error) notify('error', 'অবস্থা পরিবর্তন হয়নি: ' + error.message);
    else { notify('success', teacher.is_active ? 'শিক্ষককে নিষ্ক্রিয় করা হয়েছে।' : 'শিক্ষককে সক্রিয় করা হয়েছে।'); await load(); }
  };

  const saveHead = async () => {
    if (!supabase || !settingsId) return notify('error', 'বিভাগীয় সেটিংসের রেকর্ড পাওয়া যায়নি।');
    const selected = teachers.find((teacher) => teacher.id === headId && teacher.is_active);
    if (!selected) return notify('error', 'একজন সক্রিয় বিভাগীয় প্রধান নির্বাচন করুন।');
    const { error } = await supabase.from('attendance_settings')
      .update({ head_teacher_id: selected.id, head_of_department: selected.full_name, updated_at: new Date().toISOString() })
      .eq('id', settingsId);
    if (error) notify('error', 'বিভাগীয় প্রধান সংরক্ষণ হয়নি: ' + error.message);
    else notify('success', 'বিভাগীয় প্রধানের নাম সংরক্ষিত হয়েছে।');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2"><Users className="w-6 h-6 text-emerald-800" /> শিক্ষক ও বিভাগীয় প্রধান ব্যবস্থাপনা</h1>
        <p className="text-xs text-stone-500 mt-1">নিবন্ধিত ও অনুমোদিত শিক্ষকের তথ্য সরাসরি অ্যাকাউন্ট থেকে যুক্ত করুন। পদবি প্রশাসনিক Role পরিবর্তন করে না। নিষ্ক্রিয় করলে পুরোনো রেকর্ড মুছে যাবে না।</p>
      </div>
      {message && <div className={`p-3 rounded-lg text-xs flex gap-2 items-center ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{message.type === 'success' ? <CheckCircle2 className="w-4 h-4"/> : <AlertCircle className="w-4 h-4"/>}{message.text}</div>}

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="font-bold text-stone-900 flex items-center gap-2"><UserRoundPlus className="w-4 h-4 text-emerald-800"/> নিবন্ধিত শিক্ষক যুক্ত করুন</h2>
        <p className="text-xs text-stone-500">শিক্ষক নিবন্ধন ও বিভাগীয় অনুমোদন সম্পন্ন হলে তাঁর নাম, পদবি, যোগ্যতা, ইমেইল ও মোবাইল নম্বর এখানে স্বয়ংক্রিয়ভাবে পাওয়া যাবে। পুনরায় লিখতে হবে না।</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={selectedRegisteredId} onChange={e=>setSelectedRegisteredId(e.target.value)} className="flex-1 border rounded-lg p-2 text-xs">
            <option value="">অনুমোদিত শিক্ষক নির্বাচন করুন</option>
            {registeredTeachers.map((teacher)=><option key={teacher.id} value={teacher.id}>{teacher.full_name} — {teacher.designation || 'পদবি দেওয়া নেই'}</option>)}
          </select>
          <button type="button" disabled={!selectedRegisteredId || busy} onClick={addRegisteredTeacher} className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50">{busy ? 'যুক্ত হচ্ছে…' : 'তালিকায় যুক্ত করুন'}</button>
        </div>
        {registeredTeachers.length === 0 && <p className="text-[11px] text-stone-500">এই মুহূর্তে যুক্ত করার মতো নতুন অনুমোদিত শিক্ষক নেই। নতুন শিক্ষককে আগে নিবন্ধন ও অনুমোদন সম্পন্ন করতে হবে।</p>}
      </section>

      <details open={showManualForm} onToggle={(event) => setShowManualForm(event.currentTarget.open)} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <summary className="font-bold text-stone-900 cursor-pointer">{editingId ? 'শিক্ষকের পরিচিতি সম্পাদনা' : 'অ্যাকাউন্টবিহীন শিক্ষক যোগ করুন (ঐচ্ছিক)'}</summary>
        <p className="text-xs text-stone-500">শুধু যেসব শিক্ষক পোর্টালে অ্যাকাউন্ট খুলবেন না, তাঁদের জন্য এই বিকল্প ব্যবহার করুন। নিবন্ধিত শিক্ষকের ক্ষেত্রে উপরের তালিকা ব্যবহার করুন।</p>
        <form onSubmit={saveTeacher} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">শিক্ষকের পূর্ণ নাম<input required value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">পদবি<input value={form.designation} onChange={e=>setForm({...form,designation:e.target.value})} className="w-full border rounded-lg p-2" placeholder="সহকারী অধ্যাপক"/></label>
          <label className="space-y-1">শিক্ষাগত যোগ্যতা<input value={form.academic_qualification} onChange={e=>setForm({...form,academic_qualification:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ইমেইল<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">মোবাইল<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ছবির URL<input type="url" value={form.photo_url} onChange={e=>setForm({...form,photo_url:e.target.value})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1">ক্রম<input type="number" value={form.display_order} onChange={e=>setForm({...form,display_order:Number(e.target.value)})} className="w-full border rounded-lg p-2"/></label>
          <label className="space-y-1 sm:col-span-2">সংক্ষিপ্ত পরিচিতি<textarea value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} className="w-full border rounded-lg p-2" rows={2}/></label>
          <div className="sm:col-span-2 flex gap-2">
            <button disabled={busy} className="px-4 py-2 bg-emerald-800 text-white rounded-lg flex items-center gap-2 disabled:opacity-50"><Save className="w-4 h-4"/>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button>
            {editingId && <button type="button" onClick={()=>{setEditingId('');setForm(emptyForm);setShowManualForm(false);}} className="px-4 py-2 border rounded-lg">বাতিল</button>}
          </div>
        </form>
      </details>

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
        <h2 className="font-bold text-stone-900">শিক্ষক তালিকা ({teachers.length})</h2>
        {teachers.length === 0 && <p className="text-xs text-stone-500">এখনো কোনো শিক্ষক যোগ করা হয়নি।</p>}
        {teachers.map(teacher=><div key={teacher.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border rounded-xl p-3">
          <div className="flex items-center gap-3 min-w-0">
            {teacher.photo_url ? <img src={teacher.photo_url} alt="" className="w-12 h-12 rounded-full object-cover"/> : <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-800 flex items-center justify-center"><Users className="w-5 h-5"/></div>}
            <div className="min-w-0"><div className="font-semibold text-sm text-stone-900">{teacher.full_name}</div><div className="text-xs text-stone-500">{teacher.designation || 'পদবি উল্লেখ নেই'} · {teacher.academic_qualification || 'যোগ্যতা উল্লেখ নেই'}</div><div className="text-[11px] text-stone-400">{teacher.email || ''} {teacher.phone || ''}</div></div>
          </div>
          <div className="flex gap-2 items-center shrink-0">
            <span className={`text-[10px] px-2 py-1 rounded-full ${teacher.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-500'}`}>{teacher.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</span>
            {teacher.profile_id && <span className="text-[10px] text-sky-700">নিবন্ধিত অ্যাকাউন্ট</span>}
            <button type="button" onClick={()=>editTeacher(teacher)} className="p-2 border rounded-lg" aria-label="সম্পাদনা"><Pencil className="w-4 h-4"/></button>
            <button type="button" onClick={()=>toggleTeacher(teacher)} className="p-2 border rounded-lg" aria-label={teacher.is_active ? 'নিষ্ক্রিয়' : 'সক্রিয়'}>{teacher.is_active ? <UserX className="w-4 h-4"/> : <UserCheck className="w-4 h-4"/>}</button>
          </div>
        </div>)}
      </section>
    </div>
  );
};

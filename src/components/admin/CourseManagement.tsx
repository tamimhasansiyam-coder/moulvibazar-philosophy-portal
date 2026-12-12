import React, { useEffect, useState } from 'react';
import { Archive, BookOpen, CheckSquare, Layers, Pencil, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { Course, UserProfile } from '../../types';
import { AcademicSessionOption, CourseOffering, loadCourseOfferings, manageCourseOffering } from '../../lib/academic/offerings';

interface Props { currentUser: UserProfile | null; }
type CourseForm = { code: string; title: string; credits: string };
type CourseAction = 'edit' | 'archive' | 'restore' | 'delete' | null;
type OfferingAction = 'archive' | 'restore' | 'delete' | null;
const emptyForm: CourseForm = { code: '', title: '', credits: '3' };
const YEARS = ['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'];
const actionButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 disabled:cursor-not-allowed disabled:opacity-50';

export const CourseManagement: React.FC<Props> = ({ currentUser }) => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AcademicSessionOption[]>([]);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [showArchivedOfferings, setShowArchivedOfferings] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [offeringCourse, setOfferingCourse] = useState('');
  const [offeringSession, setOfferingSession] = useState('');
  const [offeringYear, setOfferingYear] = useState('1');
  const [saving, setSaving] = useState(false);
  const [courseSelectionAction, setCourseSelectionAction] = useState<CourseAction>(null);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [offeringSelectionAction, setOfferingSelectionAction] = useState<OfferingAction>(null);
  const [selectedOfferingIds, setSelectedOfferingIds] = useState<string[]>([]);
  const [pendingDeleteCourses, setPendingDeleteCourses] = useState<Course[]>([]);
  const [pendingDeleteOfferings, setPendingDeleteOfferings] = useState<CourseOffering[]>([]);

  const refresh = async () => {
    try {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const [courseResult, offeringData] = await Promise.all([
        supabase.from('courses').select('*').order('code'),
        loadCourseOfferings(true),
      ]);
      if (courseResult.error) throw courseResult.error;
      setCourses((courseResult.data || []) as Course[]);
      setSessions(offeringData.sessions);
      setOfferings(offeringData.offerings);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'কোর্স ও অফারিং তালিকা লোড করা যায়নি।');
    } finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);

  const reset = () => { setEditingId(null); setForm(emptyForm); };
  const startEdit = (course: Course) => {
    setEditingId(course.id);
    setForm({ code: course.code, title: course.title, credits: String(course.credits ?? 3) });
    document.getElementById('course-catalog-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saveCourse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    if (!form.code.trim() || !form.title.trim()) { setError('কোর্স কোড ও নাম পূরণ করুন।'); return; }
    setSaving(true); setError('');
    try {
      const { error: saveError } = await supabase.rpc('manage_course_catalog', {
        p_action: 'save', p_course_id: editingId, p_code: form.code.trim(),
        p_title: form.title.trim(), p_semester: null, p_credits: Number(form.credits),
      });
      if (saveError) throw saveError;
      reset(); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const courseAction = async (kind: 'archive' | 'restore' | 'delete', ids: string[]) => {
    if (!supabase || acting || ids.length === 0) return;
    setActing(true); setError('');
    try {
      for (const id of ids) {
        const { error: actionError } = await supabase.rpc('manage_course_catalog', { p_action: kind, p_course_id: id });
        if (actionError) throw actionError;
      }
      setPendingDeleteCourses([]);
      setCourseSelectionAction(null);
      setSelectedCourseIds([]);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্সের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
    finally { setActing(false); }
  };

  const runOfferingBulkAction = async (action: 'archive' | 'restore' | 'delete', ids: string[]) => {
    if (acting || ids.length === 0) return;
    setActing(true); setError('');
    try {
      for (const offeringId of ids) await manageCourseOffering({ action, offeringId });
      setPendingDeleteOfferings([]);
      setOfferingSelectionAction(null);
      setSelectedOfferingIds([]);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স অফারিংয়ের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
    finally { setActing(false); }
  };

  const saveOffering = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!offeringCourse || !offeringSession || !offeringYear) { setError('কোর্স, সেশন ও বর্ষ নির্বাচন করুন।'); return; }
    setSaving(true); setError('');
    try {
      await manageCourseOffering({ action: 'save', courseId: offeringCourse, sessionId: offeringSession, year: Number(offeringYear) });
      setOfferingCourse(''); setOfferingSession(''); setOfferingYear('1');
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স অফারিং সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const isStaff = ['teacher', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const visibleCourses = courses.filter((course) => showArchived ? course.is_active === false : course.is_active !== false);
  const visibleOfferings = offerings.filter((item) => showArchivedOfferings ? (!item.is_active || !item.session_is_active || !item.course_is_active) : (item.is_active && item.session_is_active && item.course_is_active));

  const beginCourseSelection = (action: Exclude<CourseAction, null>) => { setCourseSelectionAction(action); setSelectedCourseIds([]); };
  const toggleCourse = (id: string) => setSelectedCourseIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const applyCourseSelection = () => {
    if (!courseSelectionAction || selectedCourseIds.length === 0 || acting) return;
    if (courseSelectionAction === 'edit') {
      if (selectedCourseIds.length !== 1) return;
      const target = visibleCourses.find(item => item.id === selectedCourseIds[0]);
      if (target) { startEdit(target); setCourseSelectionAction(null); setSelectedCourseIds([]); }
    } else if (courseSelectionAction === 'delete') {
      setPendingDeleteCourses(visibleCourses.filter(item => selectedCourseIds.includes(item.id)));
    } else {
      void courseAction(courseSelectionAction, selectedCourseIds);
    }
  };

  const beginOfferingSelection = (action: Exclude<OfferingAction, null>) => { setOfferingSelectionAction(action); setSelectedOfferingIds([]); };
  const toggleOffering = (id: string) => setSelectedOfferingIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const applyOfferingSelection = () => {
    if (!offeringSelectionAction || selectedOfferingIds.length === 0 || acting) return;
    if (offeringSelectionAction === 'delete') setPendingDeleteOfferings(visibleOfferings.filter(item => selectedOfferingIds.includes(item.id)));
    else void runOfferingBulkAction(offeringSelectionAction, selectedOfferingIds);
  };

  if (!isStaff) return <div className="max-w-3xl mx-auto p-8 text-center text-sm text-stone-600">এই বিভাগ ব্যবহারের অনুমতি নেই।</div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7">
      <header className="border-b border-stone-200 pb-4 dark:border-stone-700">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 dark:text-stone-100 flex items-center gap-2"><BookOpen className="w-6 h-6 text-emerald-800" /> কোর্স ও অফারিং ব্যবস্থাপনা</h1>
        <p className="text-xs text-stone-500 mt-1">কোর্স একবার ক্যাটালগে যোগ হবে। এরপর প্রতিটি সেশন ও বর্ষের জন্য আলাদা কোর্স অফারিং তৈরি করুন।</p>
      </header>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">{error}</div>}

      <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm dark:border-stone-700 dark:bg-stone-900">
        <div className="flex items-center justify-between"><h2 className="font-bold text-stone-900 dark:text-stone-100">{editingId ? 'ক্যাটালগ কোর্স সম্পাদনা' : 'নতুন ক্যাটালগ কোর্স'}</h2>{editingId && <button type="button" onClick={reset} className="text-xs text-stone-500 inline-flex items-center gap-1"><X className="w-4 h-4"/> বাতিল</button>}</div>
        <form id="course-catalog-form" onSubmit={saveCourse} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">কোর্স কোড *<input required maxLength={40} value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="যেমন: PHI-201" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm dark:border-stone-600 dark:bg-stone-800"/></label>
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">কোর্সের নাম *<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="কোর্সের পূর্ণ নাম" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm dark:border-stone-600 dark:bg-stone-800"/></label>
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">ক্রেডিট<input required type="number" min="0" max="99" step="0.5" value={form.credits} onChange={e=>setForm({...form,credits:e.target.value})} className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm dark:border-stone-600 dark:bg-stone-800"/></label>
          <div className="w-full sm:col-span-2"><button disabled={saving} type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Save className="w-4 h-4"/>{saving ? 'সংরক্ষণ হচ্ছে...' : 'কোর্স সংরক্ষণ করুন'}</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800 dark:text-stone-100">{showArchived ? 'আর্কাইভ করা কোর্স' : 'সক্রিয় ক্যাটালগ কোর্স'} ({visibleCourses.length.toLocaleString('bn-BD')})</h3><button type="button" onClick={()=>{setShowArchived(v=>!v);setCourseSelectionAction(null);setSelectedCourseIds([]);}} className="text-xs text-emerald-800 underline dark:text-emerald-300">{showArchived ? 'সক্রিয় কোর্স' : 'আর্কাইভ দেখুন'}</button></div>
        {!loading && visibleCourses.length > 0 && <>
          <div className="flex flex-wrap justify-center gap-2.5">
            {!showArchived && <button type="button" onClick={()=>beginCourseSelection('edit')} className={actionButton+' border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'}><Pencil className="h-4 w-4"/>সম্পাদনা</button>}
            <button type="button" onClick={()=>beginCourseSelection(showArchived?'restore':'archive')} className={actionButton+' border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100 dark:hover:bg-amber-900/60'}>{showArchived?<RotateCcw className="h-4 w-4"/>:<Archive className="h-4 w-4"/>}{showArchived?'পুনরুদ্ধার':'আর্কাইভ'}</button>
            <button type="button" onClick={()=>beginCourseSelection('delete')} className={actionButton+' border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-100 dark:hover:bg-rose-900/60'}><Trash2 className="h-4 w-4"/>মুছুন</button>
          </div>
          {courseSelectionAction && <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-700 dark:bg-emerald-950/30"><div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">{courseSelectionAction==='edit'?'সম্পাদনার জন্য একটি কোর্স নির্বাচন করুন':'কাজের জন্য এক বা একাধিক কোর্স নির্বাচন করুন'} · {selectedCourseIds.length.toLocaleString('bn-BD')}টি নির্বাচিত</p>
            <div className="flex gap-2"><button type="button" onClick={()=>{setCourseSelectionAction(null);setSelectedCourseIds([]);}} className="min-h-10 rounded-lg border border-stone-300 bg-white px-3 text-xs dark:border-stone-600 dark:bg-stone-800">বাতিল</button><button type="button" disabled={selectedCourseIds.length===0||(courseSelectionAction==='edit'&&selectedCourseIds.length!==1)||acting} onClick={applyCourseSelection} className="min-h-10 rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white disabled:opacity-50">{courseSelectionAction==='edit'?'নির্বাচিত কোর্স সম্পাদনা':courseSelectionAction==='delete'?'নির্বাচিত কোর্স মুছুন':courseSelectionAction==='restore'?'নির্বাচিত কোর্স পুনরুদ্ধার':'নির্বাচিত কোর্স আর্কাইভ'}</button></div>
          </div></div>}
        </>}
        {loading ? <p className="text-xs text-stone-500">কোর্স লোড হচ্ছে...</p> : visibleCourses.length === 0 ? <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center"><BookOpen className="h-9 w-9 text-stone-400"/><p className="text-sm text-stone-600">এখনো কোনো কোর্স তৈরি হয়নি।</p><button type="button" onClick={() => document.getElementById('course-catalog-form')?.scrollIntoView({behavior:'smooth',block:'center'})} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"><Plus className="mr-1 inline h-4 w-4"/>নতুন কোর্স তৈরি করুন</button></div> :
          <div className="grid gap-3 sm:grid-cols-2">{visibleCourses.map(course=>{const selected=selectedCourseIds.includes(course.id);return <article key={course.id} className={'rounded-2xl border bg-white p-4 shadow-sm transition-all dark:bg-stone-900 '+(selected?'border-emerald-500 ring-2 ring-emerald-500/20 dark:border-emerald-400':'border-stone-200 dark:border-stone-700')}>
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-bold text-stone-900 dark:text-stone-100">{course.code} · {course.title}</p><p className="mt-1 text-xs text-stone-500">{course.credits} ক্রেডিট</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{course.is_active===false?'আর্কাইভ':'সক্রিয়'}</span></div>
            {courseSelectionAction&&<label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 text-sm dark:border-stone-700"><input type="checkbox" checked={selected} onChange={()=>toggleCourse(course.id)} className="h-5 w-5 accent-emerald-700"/><span className="font-medium text-stone-800 dark:text-stone-100">এই কোর্স নির্বাচন করুন</span></label>}
          </article>})}</div>}
        {pendingDeleteCourses.length>0&&<div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="delete-course-title" className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-stone-700 dark:bg-stone-900"><h3 id="delete-course-title" className="text-base font-bold text-stone-900 dark:text-stone-100">কোর্স মুছে ফেলার নিশ্চিতকরণ</h3><p className="mt-3 text-sm text-stone-600 dark:text-stone-300">নিচের {pendingDeleteCourses.length.toLocaleString('bn-BD')}টি কোর্স স্থায়ীভাবে মুছতে চান?</p><ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-stone-800 dark:text-stone-100">{pendingDeleteCourses.map(item=><li key={item.id}>{item.code} · {item.title}</li>)}</ul><p className="mt-2 text-xs text-stone-500">অফারিং বা একাডেমিক রেকর্ড যুক্ত থাকলে সার্ভার মুছতে বাধা দেবে।</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setPendingDeleteCourses([])} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm dark:border-stone-600">বাতিল</button><button type="button" disabled={acting} onClick={()=>void courseAction('delete',pendingDeleteCourses.map(item=>item.id))} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{acting?'মুছছে...':'নিশ্চিত করে মুছুন'}</button></div></section></div>}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 dark:border-stone-700 dark:bg-stone-900">
        <div><h2 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-800"/> নতুন কোর্স অফারিং</h2><p className="text-xs text-stone-500 mt-1">একই কোর্স বিভিন্ন সেশন ও বর্ষে আলাদাভাবে যুক্ত করা যাবে।</p></div>
        <form id="course-offering-form" onSubmit={saveOffering} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">ক্যাটালগ কোর্স *<select required value={offeringCourse} onChange={e=>setOfferingCourse(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 dark:border-stone-600 dark:bg-stone-800"><option value="">কোর্স নির্বাচন করুন</option>{courses.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}</select></label>
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">সেশন *<select required value={offeringSession} onChange={e=>setOfferingSession(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 dark:border-stone-600 dark:bg-stone-800"><option value="">সেশন নির্বাচন করুন</option>{sessions.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.session_name}</option>)}</select></label>
          <label className="text-xs text-stone-700 dark:text-stone-200 space-y-1">বর্ষ *<select required value={offeringYear} onChange={e=>setOfferingYear(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 dark:border-stone-600 dark:bg-stone-800">{YEARS.map((year,i)=><option key={year} value={String(i+1)}>{year}</option>)}</select></label>
          <div className="sm:col-span-3 flex justify-center"><button disabled={saving} type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-900 disabled:opacity-50"><Plus className="w-4 h-4"/> অফারিং যুক্ত করুন</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800 dark:text-stone-100">{showArchivedOfferings?'আর্কাইভ অফারিং':'সক্রিয় অফারিং'} ({visibleOfferings.length.toLocaleString('bn-BD')})</h3><button type="button" onClick={()=>{setShowArchivedOfferings(v=>!v);setOfferingSelectionAction(null);setSelectedOfferingIds([]);}} className="text-xs text-emerald-800 underline dark:text-emerald-300">{showArchivedOfferings?'সক্রিয় অফারিং':'আর্কাইভ দেখুন'}</button></div>
        {!loading&&visibleOfferings.length>0&&<>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button type="button" onClick={()=>beginOfferingSelection(showArchivedOfferings?'restore':'archive')} className={actionButton+' border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100 dark:hover:bg-amber-900/60'}>{showArchivedOfferings?<RotateCcw className="h-4 w-4"/>:<Archive className="h-4 w-4"/>}{showArchivedOfferings?'পুনরুদ্ধার':'আর্কাইভ'}</button>
            <button type="button" onClick={()=>beginOfferingSelection('delete')} className={actionButton+' border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-100 dark:hover:bg-rose-900/60'}><Trash2 className="h-4 w-4"/>মুছুন</button>
          </div>
          {offeringSelectionAction&&<div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-700 dark:bg-emerald-950/30"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">এক বা একাধিক অফারিং নির্বাচন করুন · {selectedOfferingIds.length.toLocaleString('bn-BD')}টি নির্বাচিত</p><div className="flex gap-2"><button type="button" onClick={()=>{setOfferingSelectionAction(null);setSelectedOfferingIds([]);}} className="min-h-10 rounded-lg border border-stone-300 bg-white px-3 text-xs dark:border-stone-600 dark:bg-stone-800">বাতিল</button><button type="button" disabled={selectedOfferingIds.length===0||acting} onClick={applyOfferingSelection} className="min-h-10 rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white disabled:opacity-50">{offeringSelectionAction==='delete'?'নির্বাচিত অফারিং মুছুন':offeringSelectionAction==='restore'?'নির্বাচিত অফারিং পুনরুদ্ধার':'নির্বাচিত অফারিং আর্কাইভ'}</button></div></div></div>}
        </>}
        {loading?<p className="text-xs text-stone-500">অফারিং লোড হচ্ছে...</p>:visibleOfferings.length===0?<div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center"><Layers className="h-9 w-9 text-stone-400"/><p className="text-sm text-stone-600">এখনো কোনো কোর্স অফারিং তৈরি হয়নি।</p><button type="button" onClick={()=>document.getElementById('course-offering-form')?.scrollIntoView({behavior:'smooth',block:'center'})} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"><Plus className="mr-1 inline h-4 w-4"/>নতুন অফারিং তৈরি করুন</button></div>:
          <div className="grid gap-3 sm:grid-cols-2">{visibleOfferings.map(item=>{const selected=selectedOfferingIds.includes(item.id);return <article key={item.id} className={'rounded-2xl border bg-white p-4 shadow-sm dark:bg-stone-900 '+(selected?'border-emerald-500 ring-2 ring-emerald-500/20 dark:border-emerald-400':'border-stone-200 dark:border-stone-700')}><div className="min-w-0"><p className="break-words text-sm font-semibold text-stone-900 dark:text-stone-100">{item.course.code} · {item.course.title}</p><p className="mt-1 text-xs text-stone-500">{item.session.session_name} · {YEARS[item.year-1]}</p><span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{item.is_active&&item.session_is_active&&item.course_is_active?'সক্রিয়':'আর্কাইভ'}</span></div>{offeringSelectionAction&&<label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 text-sm dark:border-stone-700"><input type="checkbox" checked={selected} onChange={()=>toggleOffering(item.id)} className="h-5 w-5 accent-emerald-700"/><span className="font-medium text-stone-800 dark:text-stone-100">এই অফারিং নির্বাচন করুন</span></label>}</article>})}</div>}
        {pendingDeleteOfferings.length>0&&<div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="delete-offering-title" className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-stone-700 dark:bg-stone-900"><h3 id="delete-offering-title" className="text-base font-bold text-stone-900 dark:text-stone-100">কোর্স অফারিং মুছে ফেলার নিশ্চিতকরণ</h3><p className="mt-3 text-sm text-stone-600 dark:text-stone-300">নিচের {pendingDeleteOfferings.length.toLocaleString('bn-BD')}টি অফারিং স্থায়ীভাবে মুছতে চান?</p><ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-stone-800 dark:text-stone-100">{pendingDeleteOfferings.map(item=><li key={item.id}>{item.course.code} · {item.course.title} — {item.session.session_name}, {YEARS[item.year-1]}</li>)}</ul><p className="mt-2 text-xs text-stone-500">হাজিরা, রুটিন বা ম্যাটেরিয়াল যুক্ত থাকলে সার্ভার মুছতে বাধা দেবে।</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setPendingDeleteOfferings([])} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm dark:border-stone-600">বাতিল</button><button type="button" disabled={acting} onClick={()=>void runOfferingBulkAction('delete',pendingDeleteOfferings.map(item=>item.id))} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{acting?'মুছছে...':'নিশ্চিত করে মুছুন'}</button></div></section></div>}
      </section>
    </div>
  );
};

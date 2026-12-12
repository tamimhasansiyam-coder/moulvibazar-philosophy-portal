import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, Pencil, Archive, RotateCcw, Trash2, Save, X, Layers } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { Course, UserProfile } from '../../types';
import { AcademicSessionOption, CourseOffering, loadCourseOfferings, manageCourseOffering } from '../../lib/academic/offerings';

interface Props { currentUser: UserProfile | null; }
type CourseForm = { code: string; title: string; credits: string };
const emptyForm: CourseForm = { code: '', title: '', credits: '3' };
const YEARS = ['১ম বর্ষ', '২য় বর্ষ', '৩য় বর্ষ', '৪র্থ বর্ষ'];

export const CourseManagement: React.FC<Props> = ({ currentUser }) => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AcademicSessionOption[]>([]);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showArchived, setShowআর্কাইভd] = useState(false);
  const [showArchivedOfferings, setShowআর্কাইভdOfferings] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [selectedOfferingIds, setSelectedOfferingIds] = useState<string[]>([]);
  const [courseMode, setCourseMode] = useState<'edit' | 'archive' | 'delete' | null>(null);
  const [offeringMode, setOfferingMode] = useState<'archive' | 'delete' | null>(null);
  const [acting, setActing] = useState(false);
  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [offeringCourse, setOfferingCourse] = useState('');
  const [offeringSession, setOfferingSession] = useState('');
  const [offeringYear, setOfferingYear] = useState('1');
  const [saving, setSaving] = useState(false);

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const courseAction = async (kind: 'archive' | 'restore' | 'delete') => {
    if (!supabase || acting || selectedCourseIds.length === 0) return;
    const message = kind === 'archive' ? selectedCourseIds.length + 'টি কোর্স আর্কাইভ করবেন?'
      : kind === 'restore' ? selectedCourseIds.length + 'টি কোর্স পুনরুদ্ধার করবেন?'
      : selectedCourseIds.length + 'টি কোর্স মুছুন করবেন? Offering বা একাডেমিক রেকর্ড যুক্ত থাকলে মুছতে দেওয়া হবে না।';
    if (!window.confirm(message)) return;
    setActing(true); setError('');
    try {
      for (const id of selectedCourseIds) {
        const { error: actionError } = await supabase.rpc('manage_course_catalog', { p_action: kind, p_course_id: id });
        if (actionError) throw actionError;
      }
      setSelectedCourseIds([]); setCourseMode(null); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্সের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
    finally { setActing(false); }
  };

  const editSelectedCourse = () => {
    if (selectedCourseIds.length !== 1 || showArchived) return;
    const course = visibleCourses.find(item => item.id === selectedCourseIds[0]);
    if (course) { startEdit(course); setSelectedCourseIds([]); setCourseMode(null); }
  };

  const offeringAction = async (action: 'archive' | 'restore' | 'delete') => {
    if (acting || selectedOfferingIds.length === 0) return;
    const message = action === 'archive' ? selectedOfferingIds.length + 'টি Course Offering আর্কাইভ করবেন?'
      : action === 'restore' ? selectedOfferingIds.length + 'টি Course Offering পুনরুদ্ধার করবেন?'
      : selectedOfferingIds.length + 'টি Course Offering মুছুন করবেন? হাজিরা, রুটিন বা ম্যাটেরিয়াল যুক্ত থাকলে মুছতে দেওয়া হবে না।';
    if (!window.confirm(message)) return;
    setActing(true); setError('');
    try {
      for (const id of selectedOfferingIds) await manageCourseOffering({ action, offeringId: id });
      setSelectedOfferingIds([]); setOfferingMode(null); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'অফারিংয়ের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
    finally { setActing(false); }
  };

  const toggleCourse = (id: string) => setSelectedCourseIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const toggleOffering = (id: string) => setSelectedOfferingIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);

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

  if (!isStaff) return <div className="max-w-3xl mx-auto p-8 text-center text-sm text-stone-600">এই বিভাগ ব্যবহারের অনুমতি নেই।</div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7">
      <header className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2"><BookOpen className="w-6 h-6 text-emerald-800" /> কোর্স ও অফারিং ব্যবস্থাপনা</h1>
        <p className="text-xs text-stone-500 mt-1">কোর্স একবার ক্যাটালগে যোগ হবে। এরপর প্রতিটি সেশন ও বর্ষের জন্য আলাদা কোর্স অফারিং তৈরি করুন।</p>
      </header>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-bold text-stone-900">{editingId ? 'ক্যাটালগ কোর্স সম্পাদনা' : 'নতুন ক্যাটালগ কোর্স'}</h2>{editingId && <button type="button" onClick={reset} className="text-xs text-stone-500 inline-flex items-center gap-1"><X className="w-4 h-4"/> বাতিল</button>}</div>
        <form onSubmit={saveCourse} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-stone-700 space-y-1">কোর্স কোড *<input required maxLength={40} value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="যেমন: PHI-201" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <label className="text-xs text-stone-700 space-y-1">কোর্সের নাম *<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="কোর্সের পূর্ণ নাম" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <label className="text-xs text-stone-700 space-y-1">ক্রেডিট<input required type="number" min="0" max="99" step="0.5" value={form.credits} onChange={e=>setForm({...form,credits:e.target.value})} className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <div className="flex items-end justify-center"><button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Save className="w-4 h-4"/>{saving ? 'সংরক্ষণ হচ্ছে...' : 'কোর্স সংরক্ষণ করুন'}</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchived ? 'আর্কাইভ করা কোর্স' : 'সক্রিয় ক্যাটালগ কোর্স'} ({visibleCourses.length})</h3><button type="button" onClick={()=>setShowআর্কাইভd(v=>!v)} className="text-xs text-emerald-800 underline">{showArchived ? 'সক্রিয় কোর্স' : 'আর্কাইভ দেখুন'}</button></div>
        {loading ? <p className="text-xs text-stone-500">কোর্স লোড হচ্ছে...</p> : visibleCourses.length === 0 ? <p className="text-xs text-stone-500">কোনো কোর্স নেই।</p> :
          <div className="space-y-3">
            {!courseMode ? <div className="flex flex-wrap items-center justify-center gap-2">
              {!showArchived && <button type="button" onClick={()=>{setSelectedCourseIds([]);setCourseMode('edit');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/70 dark:focus-visible:ring-offset-stone-950"><Pencil className="inline w-3.5 h-3.5 mr-1"/>Edit</button>}
              <button type="button" onClick={()=>{setSelectedCourseIds([]);setCourseMode('archive');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/60 dark:focus-visible:ring-offset-stone-950">{showArchived ? <RotateCcw className="inline w-3.5 h-3.5 mr-1"/> : <Archive className="inline w-3.5 h-3.5 mr-1"/>}{showArchived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</button>
              <button type="button" onClick={()=>{setSelectedCourseIds([]);setCourseMode('delete');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/60 dark:focus-visible:ring-offset-stone-950"><Trash2 className="inline w-3.5 h-3.5 mr-1"/>মুছুন</button>
            </div> : <div className="rounded-lg bg-stone-50 p-3 dark:bg-stone-900/60">
              <div className="flex flex-col items-center justify-center gap-2 text-center"><span className="text-xs text-stone-600 dark:text-stone-300">{selectedCourseIds.length} selected · {courseMode==='edit' ? 'একটি কোর্স নির্বাচন করুন' : courseMode==='delete' ? 'মুছে ফেলার জন্য কোর্স নির্বাচন করুন' : showArchived ? 'পুনরুদ্ধারের জন্য কোর্স নির্বাচন করুন' : 'আর্কাইভের জন্য কোর্স নির্বাচন করুন'}</span>
                <button type="button" disabled={!selectedCourseIds.length || acting || (courseMode==='edit' && selectedCourseIds.length!==1)} onClick={()=>courseMode==='edit' ? editSelectedCourse() : void courseAction(courseMode==='delete' ? 'delete' : showArchived ? 'restore' : 'archive')} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{courseMode==='edit' ? 'নির্বাচিত কোর্স সম্পাদনা' : courseMode==='delete' ? 'নির্বাচিত কোর্স মুছুন' : showArchived ? 'নির্বাচিত কোর্স পুনরুদ্ধার' : 'নির্বাচিত কোর্স আর্কাইভ'}</button>
                <button type="button" onClick={()=>{setCourseMode(null);setSelectedCourseIds([]);}} className="rounded-lg border border-stone-300 px-3 py-2 text-xs">বাতিল</button>
              </div>
            </div>}
            <div className="grid gap-2">{visibleCourses.map(course=><article key={course.id} className={`rounded-lg border p-3 flex items-center gap-3 ${selectedCourseIds.includes(course.id) ? 'border-emerald-400 bg-emerald-50/70' : 'border-stone-200'}`}>
              {courseMode && <input type="checkbox" aria-label={`Select ${course.code}`} checked={selectedCourseIds.includes(course.id)} onChange={()=>toggleCourse(course.id)} className="h-4 w-4 accent-emerald-700"/>}
              <div><p className="text-sm font-semibold">{course.code} · {course.title}</p><p className="text-xs text-stone-500">{course.credits} ক্রেডিট · পুনর্ব্যবহারযোগ্য ক্যাটালগ কোর্স</p></div>
            </article>)}</div>
          </div>}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div><h2 className="font-bold text-stone-900 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-800"/> নতুন কোর্স অফারিং</h2><p className="text-xs text-stone-500 mt-1">একই কোর্স বিভিন্ন সেশন ও বর্ষে আলাদাভাবে যুক্ত করা যাবে।</p></div>
        <form onSubmit={saveOffering} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs text-stone-700 space-y-1">ক্যাটালগ কোর্স *<select required value={offeringCourse} onChange={e=>setOfferingCourse(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">কোর্স নির্বাচন করুন</option>{courses.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">সেশন *<select required value={offeringSession} onChange={e=>setOfferingSession(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">সেশন নির্বাচন করুন</option>{sessions.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.session_name}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">বর্ষ *<select required value={offeringYear} onChange={e=>setOfferingYear(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">{YEARS.map((year,i)=><option key={year} value={String(i+1)}>{year}</option>)}</select></label>
          <div className="sm:col-span-3 flex justify-center"><button disabled={saving} type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-900 disabled:opacity-50"><Plus className="w-4 h-4"/> অফারিং যুক্ত করুন</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchivedOfferings ? 'আর্কাইভ অফারিং' : 'সক্রিয় অফারিং'} ({visibleOfferings.length})</h3><button type="button" onClick={()=>setShowআর্কাইভdOfferings(v=>!v)} className="text-xs text-emerald-800 underline">{showArchivedOfferings ? 'সক্রিয় অফারিং' : 'আর্কাইভ দেখুন'}</button></div>
        {visibleOfferings.length===0 ? <p className="text-xs text-stone-500">এখনো কোনো কোর্স অফারিং তৈরি হয়নি।</p> : <div className="space-y-3">
          {!offeringMode ? <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={()=>{setSelectedOfferingIds([]);setOfferingMode('archive');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/60 dark:focus-visible:ring-offset-stone-950">{showArchivedOfferings ? <RotateCcw className="inline w-3.5 h-3.5 mr-1"/> : <Archive className="inline w-3.5 h-3.5 mr-1"/>}{showArchivedOfferings ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</button>
            <button type="button" onClick={()=>{setSelectedOfferingIds([]);setOfferingMode('delete');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/60 dark:focus-visible:ring-offset-stone-950"><Trash2 className="inline w-3.5 h-3.5 mr-1"/>মুছুন</button>
          </div> : <div className="rounded-lg bg-stone-50 p-3 dark:bg-stone-900/60">
            <div className="flex flex-col items-center justify-center gap-2 text-center"><span className="text-xs text-stone-600 dark:text-stone-300">{selectedOfferingIds.length} selected · কোর্স অফারিং নির্বাচন করুন</span>
              <button type="button" disabled={!selectedOfferingIds.length || acting} onClick={()=>void offeringAction(offeringMode==='delete' ? 'delete' : showArchivedOfferings ? 'restore' : 'archive')} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{offeringMode==='delete' ? 'নির্বাচিত কোর্স মুছুন' : showArchivedOfferings ? 'নির্বাচিত কোর্স পুনরুদ্ধার' : 'নির্বাচিত কোর্স আর্কাইভ'}</button>
              <button type="button" onClick={()=>{setOfferingMode(null);setSelectedOfferingIds([]);}} className="rounded-lg border border-stone-300 px-3 py-2 text-xs">বাতিল</button>
            </div>
          </div>}
          <div className="grid gap-2">{visibleOfferings.map(item=><article key={item.id} className={`rounded-lg border p-3 flex items-center gap-3 ${selectedOfferingIds.includes(item.id) ? 'border-emerald-400 bg-emerald-50/70' : 'border-stone-200'}`}>
            {offeringMode && <input type="checkbox" aria-label="Select course offering" checked={selectedOfferingIds.includes(item.id)} onChange={()=>toggleOffering(item.id)} className="h-4 w-4 accent-emerald-700"/>}
            <div><p className="text-sm font-semibold">{item.course.code} · {item.course.title}</p><p className="text-xs text-stone-500">{item.session.session_name} · {YEARS[item.year-1]}</p></div>
          </article>)}</div>
        </div>}
      </section>
    </div>
  );
};

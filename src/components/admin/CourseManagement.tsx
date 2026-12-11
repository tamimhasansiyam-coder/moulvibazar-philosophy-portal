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
  const [showArchived, setShowArchived] = useState(false);
  const [showArchivedOfferings, setShowArchivedOfferings] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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

  const courseAction = async (kind: 'archive' | 'restore' | 'delete', course: Course) => {
    if (!supabase) return;
    const prompt = kind === 'archive' ? 'Archive this course? Existing records will be preserved.'
      : kind === 'restore' ? 'কোর্সটি আবার সক্রিয় করবেন?'
      : 'কোর্সটি স্থায়ীভাবে মুছবেন? কোনো Offering বা একাডেমিক রেকর্ড যুক্ত থাকলে মুছতে দেওয়া হবে না।';
    if (!window.confirm(prompt)) return;
    try {
      const { error: actionError } = await supabase.rpc('manage_course_catalog', { p_action: kind, p_course_id: course.id });
      if (actionError) throw actionError;
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্সের অবস্থা পরিবর্তন করা যায়নি।'); }
  };

  const saveOffering = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!offeringCourse || !offeringSession || !offeringYear) { setError('কোর্স, সেশন ও বর্ষ নির্বাচন করুন।'); return; }
    setSaving(true); setError('');
    try {
      await manageCourseOffering({ action: 'save', courseId: offeringCourse, sessionId: offeringSession, year: Number(offeringYear) });
      setOfferingCourse(''); setOfferingSession(''); setOfferingYear('1');
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স বরাদ্দ সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const offeringAction = async (action: 'archive' | 'restore' | 'delete', offering: CourseOffering) => {
    const message = action === 'archive' ? 'Archive this course offering?'
      : action === 'restore' ? 'এই কোর্স অফারিং আবার সক্রিয় করবেন?'
      : 'Permanently delete this course offering? কোনো হাজিরা, রুটিন বা ম্যাটেরিয়াল যুক্ত থাকলে মুছতে দেওয়া হবে না।';
    if (!window.confirm(message)) return;
    try { await manageCourseOffering({ action, offeringId: offering.id }); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'অফারিংয়ের অবস্থা পরিবর্তন করা যায়নি।'); }
  };

  const isStaff = ['teacher', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const visibleCourses = courses.filter((course) => showArchived ? course.is_active === false : course.is_active !== false);
  const visibleOfferings = offerings.filter((item) => showArchivedOfferings ? (!item.is_active || !item.session_is_active || !item.course_is_active) : (item.is_active && item.session_is_active && item.course_is_active));

  if (!isStaff) return <div className="max-w-3xl mx-auto p-8 text-center text-sm text-stone-600">এই বিভাগ ব্যবহারের অনুমতি নেই।</div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7">
      <header className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2"><BookOpen className="w-6 h-6 text-emerald-800" /> Course & Offering Management</h1>
        <p className="text-xs text-stone-500 mt-1">Add a course to the catalog once, then create offerings for each session and year.</p>
      </header>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-bold text-stone-900">{editingId ? 'Edit Catalog Course' : 'New Catalog Course'}</h2>{editingId && <button type="button" onClick={reset} className="text-xs text-stone-500 inline-flex items-center gap-1"><X className="w-4 h-4"/> Cancel</button>}</div>
        <form onSubmit={saveCourse} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-stone-700 space-y-1">Course Code *<input required maxLength={40} value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="যেমন: PHI-201" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <label className="text-xs text-stone-700 space-y-1">Course Name *<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="কোর্সের পূর্ণ নাম" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <label className="text-xs text-stone-700 space-y-1">Credits<input required type="number" min="0" max="99" step="0.5" value={form.credits} onChange={e=>setForm({...form,credits:e.target.value})} className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"/></label>
          <div className="flex items-end"><button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Save className="w-4 h-4"/>{saving ? 'Saving...' : 'Save Course'}</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchived ? 'Archived Courses' : 'Active Catalog Courses'} ({visibleCourses.length})</h3><button type="button" onClick={()=>setShowArchived(v=>!v)} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50">{showArchived ? 'Active Courses' : 'View Archive'}</button></div>
        {loading ? <p className="text-xs text-stone-500">Loading courses...</p> : visibleCourses.length === 0 ? <p className="text-xs text-stone-500">No courses found.</p> :
          <div className="grid gap-2">{visibleCourses.map(course=><article key={course.id} className="rounded-lg border border-stone-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><p className="text-sm font-semibold">{course.code} · {course.title}</p><p className="text-xs text-stone-500">{course.credits} Credits · পুনর্ব্যবহারযোগ্য Catalog Course</p></div><div className="flex flex-wrap gap-2">{!showArchived && <button type="button" onClick={()=>startEdit(course)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50"><Pencil className="w-4 h-4"/> Edit</button>}{!showArchived ? <><button type="button" onClick={()=>void courseAction('archive',course)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-amber-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50"><Archive className="inline w-3 h-3"/> Archive</button><button type="button" onClick={()=>void courseAction('delete',course)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50"><Trash2 className="inline w-3 h-3"/> Delete</button></> : <><button type="button" onClick={()=>void courseAction('restore',course)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50"><RotateCcw className="inline w-3 h-3"/> Restore</button><button type="button" onClick={()=>void courseAction('delete',course)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50"><Trash2 className="inline w-3 h-3"/> Delete</button></>}</div></article>)}</div>}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div><h2 className="font-bold text-stone-900 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-800"/> New Course Offering</h2><p className="text-xs text-stone-500 mt-1">The same course can be offered in different sessions and years.</p></div>
        <form onSubmit={saveOffering} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs text-stone-700 space-y-1">Catalog Course *<select required value={offeringCourse} onChange={e=>setOfferingCourse(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">Select Course</option>{courses.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">Session *<select required value={offeringSession} onChange={e=>setOfferingSession(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">Select Session</option>{sessions.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.session_name}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">Year *<select required value={offeringYear} onChange={e=>setOfferingYear(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">{YEARS.map((year,i)=><option key={year} value={String(i+1)}>{year}</option>)}</select></label>
          <div className="sm:col-span-3"><button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Plus className="w-4 h-4"/> Add Offering</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchivedOfferings ? 'Archived Course Assignments' : 'Active Course Assignments'} ({visibleOfferings.length})</h3><button type="button" onClick={()=>setShowArchivedOfferings(v=>!v)} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50">{showArchivedOfferings ? 'Active Course Offerings' : 'View Archive'}</button></div>
        {visibleOfferings.length===0 ? <p className="text-xs text-stone-500">No course offerings have been created yet.</p> : <div className="grid gap-2">{visibleOfferings.map(item=><article key={item.id} className="rounded-lg border border-stone-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><p className="text-sm font-semibold">{item.course.code} · {item.course.title}</p><p className="text-xs text-stone-500">{item.session.session_name} · {YEARS[item.year-1]}</p></div><div className="flex flex-wrap gap-2">{!showArchivedOfferings ? <><button type="button" onClick={()=>void offeringAction('archive',item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-amber-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50">আর্কাইভ</button><button type="button" onClick={()=>void offeringAction('delete',item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50">মুছে ফেলুন</button></> : <><button type="button" onClick={()=>void offeringAction('restore',item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50">পুনরায় চালু</button><button type="button" onClick={()=>void offeringAction('delete',item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50">মুছে ফেলুন</button></>}</div></article>)}</div>}
      </section>
    </div>
  );
};

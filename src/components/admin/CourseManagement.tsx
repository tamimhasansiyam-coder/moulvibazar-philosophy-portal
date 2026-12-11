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
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [selectedOfferingIds, setSelectedOfferingIds] = useState<string[]>([]);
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
    const prompt = kind === 'archive'
      ? selectedCourseIds.length + 'টি কোর্স Archive করবেন? বিদ্যমান একাডেমিক রেকর্ড অক্ষত থাকবে।'
      : kind === 'restore' ? selectedCourseIds.length + 'টি কোর্স Restore করবেন?'
      : selectedCourseIds.length + 'টি কোর্স স্থায়ীভাবে মুছবেন? Offering বা একাডেমিক রেকর্ড যুক্ত থাকলে সংশ্লিষ্ট কোর্স মুছতে দেওয়া হবে না।';
    if (!window.confirm(prompt)) return;
    setActing(true); setError('');
    try {
      for (const id of selectedCourseIds) {
        const { error: actionError } = await supabase.rpc('manage_course_catalog', { p_action: kind, p_course_id: id });
        if (actionError) throw actionError;
      }
      setSelectedCourseIds([]); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্সের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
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
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স বরাদ্দ সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const offeringAction = async (action: 'archive' | 'restore' | 'delete') => {
    if (acting || selectedOfferingIds.length === 0) return;
    const message = action === 'archive'
      ? selectedOfferingIds.length + 'টি Course Offering Archive করবেন?'
      : action === 'restore' ? selectedOfferingIds.length + 'টি Course Offering Restore করবেন?'
      : selectedOfferingIds.length + 'টি Course Offering স্থায়ীভাবে Delete করবেন? হাজিরা, রুটিন বা ম্যাটেরিয়াল যুক্ত থাকলে সংশ্লিষ্ট Offering মুছতে দেওয়া হবে না।';
    if (!window.confirm(message)) return;
    setActing(true); setError('');
    try {
      for (const id of selectedOfferingIds) await manageCourseOffering({ action, offeringId: id });
      setSelectedOfferingIds([]); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'অফারিংয়ের অবস্থা পরিবর্তন করা যায়নি।'); await refresh(); }
    finally { setActing(false); }
  };

  const toggleCourse = (id: string) => setSelectedCourseIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const toggleOffering = (id: string) => setSelectedOfferingIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const editSelectedCourse = () => {
    if (selectedCourseIds.length !== 1 || showArchived) return;
    const course = visibleCourses.find(item => item.id === selectedCourseIds[0]);
    if (course) startEdit(course);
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
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchived ? 'Archived Courses' : 'Active Catalog Courses'} ({visibleCourses.length})</h3><button type="button" onClick={()=>setShowArchived(v=>!v)} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-transparent dark:text-emerald-300 dark:hover:bg-emerald-950/40">{showArchived ? 'Active Courses' : 'View Archive'}</button></div>
        {loading ? <p className="text-xs text-stone-500">Loading courses...</p> : visibleCourses.length === 0 ? <p className="text-xs text-stone-500">No courses found.</p> :
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 p-2 dark:bg-stone-900/60">
              <span className="mr-auto text-xs font-medium text-stone-600 dark:text-stone-300">{selectedCourseIds.length} selected</span>
              {!showArchived && <button type="button" disabled={selectedCourseIds.length !== 1 || acting} onClick={editSelectedCourse} className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40 dark:border-emerald-800 dark:bg-transparent dark:text-emerald-300"><Pencil className="mr-1 inline h-3.5 w-3.5"/>Edit</button>}
              <button type="button" disabled={!selectedCourseIds.length || acting} onClick={()=>void courseAction(showArchived ? 'restore' : 'archive')} className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-40 dark:border-amber-800 dark:bg-transparent dark:text-amber-300">{showArchived ? <RotateCcw className="mr-1 inline h-3.5 w-3.5"/> : <Archive className="mr-1 inline h-3.5 w-3.5"/>}{showArchived ? 'Restore' : 'Archive'}</button>
              <button type="button" disabled={!selectedCourseIds.length || acting} onClick={()=>void courseAction('delete')} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-40 dark:border-rose-800 dark:bg-transparent dark:text-rose-300"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>Delete</button>
              <button type="button" disabled={!selectedCourseIds.length || acting} onClick={()=>setSelectedCourseIds([])} className="rounded-lg px-2 py-2 text-xs text-stone-500 disabled:opacity-40">Clear</button>
            </div>
            <div className="grid gap-2">{visibleCourses.map(course=><label key={course.id} className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${selectedCourseIds.includes(course.id) ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/20' : 'border-stone-200'}`}>
              <input type="checkbox" checked={selectedCourseIds.includes(course.id)} onChange={()=>toggleCourse(course.id)} className="h-4 w-4 accent-emerald-700"/>
              <div><p className="text-sm font-semibold">{course.code} · {course.title}</p><p className="text-xs text-stone-500">{course.credits} Credits · পুনর্ব্যবহারযোগ্য Catalog Course</p></div>
            </label>)}</div>
          </div>}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div><h2 className="font-bold text-stone-900 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-800"/> New Course Offering</h2><p className="text-xs text-stone-500 mt-1">The same course can be offered in different sessions and years.</p></div>
        <form onSubmit={saveOffering} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs text-stone-700 space-y-1">Catalog Course *<select required value={offeringCourse} onChange={e=>setOfferingCourse(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">Select Course</option>{courses.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">Session *<select required value={offeringSession} onChange={e=>setOfferingSession(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"><option value="">Select Session</option>{sessions.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.session_name}</option>)}</select></label>
          <label className="text-xs text-stone-700 space-y-1">Year *<select required value={offeringYear} onChange={e=>setOfferingYear(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">{YEARS.map((year,i)=><option key={year} value={String(i+1)}>{year}</option>)}</select></label>
          <div className="sm:col-span-3"><button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Plus className="w-4 h-4"/> Add Offering</button></div>
        </form>
        <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">{showArchivedOfferings ? 'Archived Course Assignments' : 'Active Course Assignments'} ({visibleOfferings.length})</h3><button type="button" onClick={()=>setShowArchivedOfferings(v=>!v)} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-transparent dark:text-emerald-300 dark:hover:bg-emerald-950/40">{showArchivedOfferings ? 'Active Course Offerings' : 'View Archive'}</button></div>
         {visibleOfferings.length===0 ? <p className="text-xs text-stone-500">No course offerings have been created yet.</p> : <div className="space-y-3">
           <div className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 p-2 dark:bg-stone-900/60">
             <span className="mr-auto text-xs font-medium text-stone-600 dark:text-stone-300">{selectedOfferingIds.length} selected</span>
             <button type="button" disabled={!selectedOfferingIds.length || acting} onClick={()=>void offeringAction(showArchivedOfferings ? 'restore' : 'archive')} className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-40 dark:border-amber-800 dark:bg-transparent dark:text-amber-300">{showArchivedOfferings ? <RotateCcw className="mr-1 inline h-3.5 w-3.5"/> : <Archive className="mr-1 inline h-3.5 w-3.5"/>}{showArchivedOfferings ? 'Restore' : 'Archive'}</button>
             <button type="button" disabled={!selectedOfferingIds.length || acting} onClick={()=>void offeringAction('delete')} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-40 dark:border-rose-800 dark:bg-transparent dark:text-rose-300"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>Delete</button>
             <button type="button" disabled={!selectedOfferingIds.length || acting} onClick={()=>setSelectedOfferingIds([])} className="rounded-lg px-2 py-2 text-xs text-stone-500 disabled:opacity-40">Clear</button>
           </div>
           <div className="grid gap-2">{visibleOfferings.map(item=><label key={item.id} className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${selectedOfferingIds.includes(item.id) ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/20' : 'border-stone-200'}`}>
             <input type="checkbox" checked={selectedOfferingIds.includes(item.id)} onChange={()=>toggleOffering(item.id)} className="h-4 w-4 accent-emerald-700"/>
             <div><p className="text-sm font-semibold">{item.course.code} · {item.course.title}</p><p className="text-xs text-stone-500">{item.session.session_name} · {YEARS[item.year-1]}</p></div>
           </label>)}</div>
         </div>}
      </section>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, Pencil, Archive, RotateCcw, Trash2, Save, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { Course, UserProfile } from '../../types';
import { AcademicSessionSelect } from '../shared/AcademicSessionSelect';

interface Props { currentUser: UserProfile | null; }
type CourseForm = { code: string; title: string; semester: string; credits: string };
const emptyForm: CourseForm = { code: '', title: '', semester: '', credits: '3' };

export const CourseManagement: React.FC<Props> = ({ currentUser }) => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    try {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const { data, error: queryError } = await supabase.from('courses').select('*').order('code');
      if (queryError) throw queryError;
      setCourses((data || []) as Course[]);
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'কোর্স তালিকা লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void refresh(); }, []);

  const reset = () => { setEditingId(null); setForm(emptyForm); };
  const startEdit = (course: Course) => {
    setEditingId(course.id);
    setForm({ code: course.code, title: course.title, semester: course.semester, credits: String(course.credits ?? 3) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    if (!form.code.trim() || !form.title.trim() || !form.semester.trim()) {
      setError('কোর্স কোড, নাম এবং সেশন পূরণ করুন।'); return;
    }
    setSaving(true); setError('');
    try {
      const { error: saveError } = await supabase.rpc('manage_course_catalog', {
        p_action: 'save', p_course_id: editingId, p_code: form.code.trim(),
        p_title: form.title.trim(), p_semester: form.semester.trim(), p_credits: Number(form.credits),
      });
      if (saveError) throw saveError;
      reset(); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'কোর্স সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const action = async (kind: 'archive' | 'restore' | 'delete', course: Course) => {
    if (!supabase) return;
    const prompt = kind === 'archive'
      ? 'কোর্সটি Archive করবেন? পুরোনো একাডেমিক রেকর্ড অক্ষত থাকবে।'
      : kind === 'restore' ? 'কোর্সটি আবার Active করবেন?'
      : 'কোর্সটি স্থায়ীভাবে মুছবেন? ব্যবহৃত কোর্স মুছতে দেওয়া হবে না।';
    if (!window.confirm(prompt)) return;
    setError('');
    try {
      const { error: actionError } = await supabase.rpc('manage_course_catalog', {
        p_action: kind, p_course_id: course.id,
      });
      if (actionError) throw actionError;
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'কোর্সের অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const visible = courses.filter((course) =>
    showArchived
      ? (course as Course & { is_active?: boolean }).is_active === false
      : (course as Course & { is_active?: boolean }).is_active !== false
  );
  const isStaff = ['teacher', 'department_admin', 'super_admin'].includes(currentUser?.role || '');

  if (!isStaff) return <div className="max-w-3xl mx-auto p-8 text-center text-sm text-stone-600">এই বিভাগ ব্যবহারের অনুমতি নেই।</div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2"><BookOpen className="w-6 h-6 text-emerald-800" /> কোর্স ব্যবস্থাপনা</h1>
          <p className="text-xs text-stone-500 mt-1">জাতীয় বিশ্ববিদ্যালয়ের বর্ষভিত্তিক কোর্স তালিকা; সেশন ও কোর্স বিভাগীয়ভাবে পরিচালিত হবে।</p>
        </div>
        <button type="button" onClick={() => { reset(); window.scrollTo({top:0,behavior:'smooth'}); }} className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white"><Plus className="w-4 h-4" /> নতুন কোর্স</button>
      </header>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}

      <form onSubmit={save} className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-stone-900">{editingId ? 'কোর্স সম্পাদনা' : 'নতুন কোর্স যোগ করুন'}</h2>
          {editingId && <button type="button" onClick={reset} className="text-xs text-stone-500 inline-flex items-center gap-1"><X className="w-4 h-4" /> বাতিল</button>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-stone-700 space-y-1">কোর্স কোড *
            <input required maxLength={40} value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="যেমন: PHI-201" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="text-xs text-stone-700 space-y-1">কোর্সের নাম *
            <input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="কোর্সের পূর্ণ নাম" className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="text-xs text-stone-700 space-y-1">সেশন *
            <AcademicSessionSelect required value={form.semester} onChange={(value)=>setForm({...form,semester:value})} className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="text-xs text-stone-700 space-y-1">ক্রেডিট
            <input required type="number" min="0" max="99" step="0.5" value={form.credits} onChange={e=>setForm({...form,credits:e.target.value})} className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          </label>
        </div>
        <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : 'কোর্স সংরক্ষণ করুন'}</button>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-stone-900">{showArchived ? 'Archived কোর্স' : 'সক্রিয় কোর্স'} ({visible.length})</h2>
          <button type="button" onClick={()=>setShowArchived(v=>!v)} className="text-xs text-emerald-800 underline">{showArchived ? 'সক্রিয় কোর্স দেখুন' : 'Archived কোর্স দেখুন'}</button>
        </div>
        {loading ? <p className="p-8 text-center text-xs text-stone-500">কোর্স তালিকা লোড হচ্ছে...</p> :
          visible.length === 0 ? <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-xs text-stone-500">এখানে কোনো কোর্স নেই।</p> :
          <div className="grid gap-3">
            {visible.map(course => <article key={course.id} className="rounded-xl border border-stone-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div><p className="font-semibold text-sm text-stone-900">{course.code} · {course.title}</p><p className="mt-1 text-xs text-stone-500">{course.semester} · {course.credits} ক্রেডিট</p></div>
              <div className="flex flex-wrap gap-2">
                {!showArchived && <button type="button" onClick={()=>startEdit(course)} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-xs"><Pencil className="w-3.5 h-3.5"/> সম্পাদনা</button>}
                {!showArchived ? <><button type="button" onClick={()=>void action('archive',course)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-2 text-xs text-amber-800"><Archive className="w-3.5 h-3.5"/> Archive</button><button type="button" onClick={()=>void action('delete',course)} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-2 text-xs text-rose-800"><Trash2 className="w-3.5 h-3.5"/> Delete</button></> :
                  <><button type="button" onClick={()=>void action('restore',course)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-2 text-xs text-emerald-800"><RotateCcw className="w-3.5 h-3.5"/> Restore</button><button type="button" onClick={()=>void action('delete',course)} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-2 text-xs text-rose-800"><Trash2 className="w-3.5 h-3.5"/> Delete</button></>}
              </div>
            </article>)}
          </div>}
      </section>
    </div>
  );
};

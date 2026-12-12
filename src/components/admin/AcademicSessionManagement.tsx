import React, { useEffect, useState } from 'react';
import { Archive, Calendar, Pencil, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type AcademicSession = { id: string; session_name: string; is_active: boolean };
export const AcademicSessionManagement: React.FC = () => {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<AcademicSession | null>(null);

  const refresh = async () => {
    try {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const { data, error: queryError } = await supabase.from('academic_sessions').select('id,session_name,is_active').order('session_name', { ascending: false });
      if (queryError) throw queryError;
      setSessions((data || []) as AcademicSession[]);
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন তালিকা লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void refresh(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || saving || !name.trim()) return;
    setSaving(true); setError('');
    try {
      const { error: saveError } = await supabase.rpc('manage_academic_session', {
        p_action: 'save', p_session_id: editingId, p_session_name: name.trim(),
      });
      if (saveError) throw saveError;
      setName(''); setEditingId(null);
      setPendingDelete(null);
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const runSelectedAction = async (kind: 'archive' | 'restore' | 'delete', ids: string[]) => {
    if (!supabase || acting || ids.length === 0) return;
    setActing(true); setError('');
    try {
      for (const id of ids) {
        const { error: actionError } = await supabase.rpc('manage_academic_session', { p_action: kind, p_session_id: id });
        if (actionError) throw actionError;
      }
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন পরিবর্তন করা যায়নি।');
      await refresh();
    } finally { setActing(false); }
  };

  const visible = sessions.filter((item) => showArchived ? !item.is_active : item.is_active);
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900">সেশন ব্যবস্থাপনা</h2>
          <p className="text-xs text-stone-500 mt-1">শিক্ষাবর্ষ ও সেশন পরিচালনা করুন।</p>
        </div>
        <button type="button" onClick={() => setShowArchived(v => !v)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-900/40">
          {showArchived ? 'সক্রিয় সেশন দেখুন' : 'আর্কাইভ সেশন দেখুন'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}
      <form id="session-form" onSubmit={save} className="flex flex-col sm:flex-row justify-center gap-2">
        <input id="session-name-input" required maxLength={40} value={name} onChange={e => setName(e.target.value)}
          placeholder="যেমন: ২০২৩-২০২৪" className="flex-1 rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
        <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'সেশন যোগ করুন'}
        </button>
        {editingId && <button type="button" onClick={() => { setEditingId(null); setName(''); }} className="rounded-lg border border-stone-300 px-3 py-2 text-xs"><X className="inline w-4 h-4" /> বাতিল</button>}
      </form>
      {loading ? <p className="text-center text-xs text-stone-500 p-5">সেশন লোড হচ্ছে...</p> : visible.length === 0 ?
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center">
          <Calendar className="h-9 w-9 text-stone-400" />
          <p className="text-sm text-stone-600">এখনো কোনো সেশন তৈরি হয়নি।</p>
          <button type="button" onClick={() => document.getElementById('session-name-input')?.focus()} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white">+ নতুন সেশন তৈরি করুন</button>
        </div> :
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map(item => (
            <article key={item.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-semibold text-stone-900 dark:text-stone-100 break-words">{item.session_name}</p><p className="mt-1 text-xs text-stone-500">{item.is_active ? 'সক্রিয় সেশন' : 'আর্কাইভ করা সেশন'}</p></div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800">{item.is_active ? 'সক্রিয়' : 'আর্কাইভ'}</span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-1">
                {!showArchived && <button type="button" onClick={() => { setEditingId(item.id); setName(item.session_name); }} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"><Pencil className="h-3.5 w-3.5"/>সম্পাদনা</button>}
                <button type="button" disabled={acting} onClick={() => void runSelectedAction(showArchived ? 'restore' : 'archive', [item.id])} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-amber-200/80 bg-amber-50 px-3 text-xs font-semibold text-amber-900 shadow-sm transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70">{showArchived ? <RotateCcw className="h-3.5 w-3.5"/> : <Archive className="h-3.5 w-3.5"/>}{showArchived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</button>
                <button type="button" aria-label="সেশন মুছুন" disabled={acting} onClick={() => setPendingDelete(item)} className="ml-auto inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 shadow-sm transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/70"><Trash2 className="h-3.5 w-3.5"/>মুছুন</button>
              </div>
            </article>
          ))}
        </div>}
      {pendingDelete && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="delete-session-title" className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl">
            <h3 id="delete-session-title" className="text-base font-bold text-stone-900">সেশন মুছে ফেলার নিশ্চিতকরণ</h3>
            <p className="mt-3 text-sm text-stone-600">আপনি কি <strong className="text-stone-900">{pendingDelete.session_name}</strong> সেশনটি স্থায়ীভাবে মুছতে চান? সংশ্লিষ্ট একাডেমিক রেকর্ড থাকলে সার্ভার মুছতে বাধা দেবে।</p>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm">বাতিল</button><button type="button" disabled={acting} onClick={() => void runSelectedAction('delete', [pendingDelete.id])} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{acting ? 'মুছছে...' : 'নিশ্চিত করে মুছুন'}</button></div>
          </section>
        </div>}
    </section>
  );
};

import React, { useEffect, useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type AcademicSession = { id: string; session_name: string; is_active: boolean };
export const AcademicSessionManagement: React.FC = () => {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const action = async (kind: 'archive' | 'restore' | 'delete', item: AcademicSession) => {
    if (!supabase) return;
    const message = kind === 'delete'
      ? 'এই সেশন স্থায়ীভাবে মুছবেন? কোনো একাডেমিক রেকর্ড যুক্ত থাকলে সিস্টেম মুছতে দেবে না।'
      : kind === 'archive' ? 'সেশনটি Archive করবেন? পুরোনো রেকর্ড অক্ষত থাকবে।' : 'সেশনটি আবার সক্রিয় করবেন?';
    if (!window.confirm(message)) return;
    try {
      const { error: actionError } = await supabase.rpc('manage_academic_session', { p_action: kind, p_session_id: item.id });
      if (actionError) throw actionError;
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন পরিবর্তন করা যায়নি।');
    }
  };

  const visible = sessions.filter((item) => showArchived ? !item.is_active : item.is_active);
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900">সেশন ব্যবস্থাপনা</h2>
          <p className="text-xs text-stone-500 mt-1">জাতীয় বিশ্ববিদ্যালয়ের শিক্ষাবর্ষ ও সেশন যোগ, সম্পাদনা, আর্কাইভ এবং মুছে ফেলুন।</p>
        </div>
        <button type="button" onClick={() => setShowArchived(v => !v)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50">
          {showArchived ? 'সক্রিয় সেশন দেখুন' : 'আর্কাইভ করা সেশন দেখুন'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}
      <form onSubmit={save} className="flex flex-col sm:flex-row gap-2">
        <input required maxLength={40} value={name} onChange={e => setName(e.target.value)}
          placeholder="যেমন: ২০২৩-২০২৪" className="flex-1 rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
        <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'নতুন সেশন যোগ'}
        </button>
        {editingId && <button type="button" onClick={() => { setEditingId(null); setName(''); }} className="rounded-lg border border-stone-300 px-3 py-2 text-xs"><X className="inline w-4 h-4" /> বাতিল</button>}
      </form>
      {loading ? <p className="text-center text-xs text-stone-500 p-5">সেশন লোড হচ্ছে...</p> : visible.length === 0 ?
        <p className="text-center text-xs text-stone-500 p-5 border border-dashed rounded-lg">কোনো সেশন নেই।</p> :
        <div className="grid gap-2">{visible.map(item => <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-stone-200 p-3">
          <strong className="text-sm text-stone-800">{item.session_name}</strong>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
            {!showArchived && <button type="button" onClick={() => { setEditingId(item.id); setName(item.session_name); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50"><Pencil className="w-4 h-4"/> সম্পাদনা</button>}
            {showArchived ? <button type="button" onClick={() => void action('restore', item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50"><RotateCcw className="w-4 h-4"/> পুনরায় চালু</button> :
              <button type="button" onClick={() => void action('archive', item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-amber-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/40 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50"><Archive className="w-4 h-4"/> আর্কাইভ</button>}
            <button type="button" onClick={() => void action('delete', item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-rose-100 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-900/50"><Trash2 className="w-4 h-4"/> মুছে ফেলুন</button>
          </div>
        </div>)}</div>}
    </section>
  );
};

import React, { useEffect, useState } from 'react';
import { Archive, Calendar, CheckSquare, Pencil, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type AcademicSession = { id: string; session_name: string; is_active: boolean };
type SelectionAction = 'edit' | 'archive' | 'restore' | 'delete' | null;

const actionButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 disabled:cursor-not-allowed disabled:opacity-50';

export const AcademicSessionManagement: React.FC = () => {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selectionAction, setSelectionAction] = useState<SelectionAction>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<AcademicSession[]>([]);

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

  const beginSelection = (action: Exclude<SelectionAction, null>) => {
    setSelectionAction(action);
    setSelectedIds([]);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const runSelectedAction = async (kind: 'archive' | 'restore' | 'delete', ids: string[]) => {
    if (!supabase || acting || ids.length === 0) return;
    setActing(true); setError('');
    try {
      for (const id of ids) {
        const { error: actionError } = await supabase.rpc('manage_academic_session', { p_action: kind, p_session_id: id });
        if (actionError) throw actionError;
      }
      setPendingDelete([]);
      setSelectionAction(null);
      setSelectedIds([]);
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন পরিবর্তন করা যায়নি।');
      await refresh();
    } finally { setActing(false); }
  };

  const applySelection = () => {
    if (!selectionAction || selectedIds.length === 0 || acting) return;
    if (selectionAction === 'edit') {
      if (selectedIds.length !== 1) return;
      const target = visible.find((item) => item.id === selectedIds[0]);
      if (target) { setEditingId(target.id); setName(target.session_name); setSelectionAction(null); setSelectedIds([]); document.getElementById('session-name-input')?.focus(); }
      return;
    }
    if (selectionAction === 'delete') {
      setPendingDelete(visible.filter((item) => selectedIds.includes(item.id)));
      return;
    }
    void runSelectedAction(selectionAction, selectedIds);
  };

  const visible = sessions.filter((item) => showArchived ? !item.is_active : item.is_active);
  const selectedCount = selectedIds.length;
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm dark:border-stone-700 dark:bg-stone-900">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">সেশন ব্যবস্থাপনা</h2>
          <p className="text-xs text-stone-500 mt-1">শিক্ষাবর্ষ ও সেশন পরিচালনা করুন।</p>
        </div>
        <button type="button" onClick={() => { setShowArchived(v => !v); setSelectionAction(null); setSelectedIds([]); }} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-900/40">
          {showArchived ? 'সক্রিয় সেশন দেখুন' : 'আর্কাইভ সেশন দেখুন'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">{error}</div>}
      <form id="session-form" onSubmit={save} className="flex flex-col sm:flex-row justify-center gap-2">
        <input id="session-name-input" required maxLength={40} value={name} onChange={e => setName(e.target.value)}
          placeholder="যেমন: ২০২৩-২০২৪" className="min-h-11 flex-1 rounded-lg border border-stone-300 px-3 py-2.5 text-sm dark:border-stone-600 dark:bg-stone-800" />
        <button disabled={saving} type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'সেশন যোগ করুন'}
        </button>
        {editingId && <button type="button" onClick={() => { setEditingId(null); setName(''); }} className="min-h-11 rounded-lg border border-stone-300 px-3 py-2 text-xs dark:border-stone-600"><X className="inline w-4 h-4" /> বাতিল</button>}
      </form>
      {!loading && visible.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-center gap-2.5">
            {!showArchived && <button type="button" onClick={() => beginSelection('edit')} className={actionButton + ' border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'}><Pencil className="h-4 w-4"/>সম্পাদনা</button>}
            <button type="button" onClick={() => beginSelection(showArchived ? 'restore' : 'archive')} className={actionButton + ' border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100 dark:hover:bg-amber-900/60'}>{showArchived ? <RotateCcw className="h-4 w-4"/> : <Archive className="h-4 w-4"/>}{showArchived ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</button>
            <button type="button" onClick={() => beginSelection('delete')} className={actionButton + ' border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-100 dark:hover:bg-rose-900/60'}><Trash2 className="h-4 w-4"/>মুছুন</button>
          </div>
          {selectionAction && <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-700 dark:bg-emerald-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">{selectionAction === 'edit' ? 'সম্পাদনার জন্য একটি সেশন নির্বাচন করুন' : 'কাজের জন্য এক বা একাধিক সেশন নির্বাচন করুন'} · {selectedCount.toLocaleString('bn-BD')}টি নির্বাচিত</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setSelectionAction(null); setSelectedIds([]); }} className="min-h-10 rounded-lg border border-stone-300 bg-white px-3 text-xs dark:border-stone-600 dark:bg-stone-800">বাতিল</button>
                <button type="button" disabled={selectedCount === 0 || (selectionAction === 'edit' && selectedCount !== 1) || acting} onClick={applySelection} className="min-h-10 rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white disabled:opacity-50">{acting ? 'অপেক্ষা করুন...' : selectionAction === 'edit' ? 'নির্বাচিত সেশন সম্পাদনা' : selectionAction === 'delete' ? 'নির্বাচিত সেশন মুছুন' : selectionAction === 'restore' ? 'নির্বাচিত সেশন পুনরুদ্ধার' : 'নির্বাচিত সেশন আর্কাইভ'}</button>
              </div>
            </div>
          </div>}
        </div>
      )}
      {loading ? <p className="text-center text-xs text-stone-500 p-5">সেশন লোড হচ্ছে...</p> : visible.length === 0 ?
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center">
          <Calendar className="h-9 w-9 text-stone-400" />
          <p className="text-sm text-stone-600">এখনো কোনো সেশন তৈরি হয়নি।</p>
          <button type="button" onClick={() => document.getElementById('session-name-input')?.focus()} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white">+ নতুন সেশন তৈরি করুন</button>
        </div> :
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map(item => {
            const selected = selectedIds.includes(item.id);
            return <article key={item.id} className={'rounded-2xl border bg-white p-4 shadow-sm transition-all dark:bg-stone-900 ' + (selected ? 'border-emerald-500 ring-2 ring-emerald-500/20 dark:border-emerald-400' : 'border-stone-200 dark:border-stone-700')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-semibold text-stone-900 dark:text-stone-100 break-words">{item.session_name}</p><p className="mt-1 text-xs text-stone-500">{item.is_active ? 'সক্রিয় সেশন' : 'আর্কাইভ করা সেশন'}</p></div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{item.is_active ? 'সক্রিয়' : 'আর্কাইভ'}</span>
              </div>
              {selectionAction && <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 text-sm dark:border-stone-700">
                <input type="checkbox" checked={selected} onChange={() => toggleSelected(item.id)} className="h-5 w-5 accent-emerald-700"/>
                <span className="font-medium text-stone-800 dark:text-stone-100">এই সেশন নির্বাচন করুন</span>
              </label>}
            </article>;
          })}
        </div>}
      {pendingDelete.length > 0 && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="delete-session-title" className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-stone-700 dark:bg-stone-900">
          <h3 id="delete-session-title" className="text-base font-bold text-stone-900 dark:text-stone-100">সেশন মুছে ফেলার নিশ্চিতকরণ</h3>
          <p className="mt-3 text-sm text-stone-600 dark:text-stone-300">নিচের {pendingDelete.length.toLocaleString('bn-BD')}টি সেশন স্থায়ীভাবে মুছতে চান?</p>
          <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-stone-800 dark:text-stone-100">{pendingDelete.map(item => <li key={item.id}>{item.session_name}</li>)}</ul>
          <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete([])} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm dark:border-stone-600">বাতিল</button><button type="button" disabled={acting} onClick={() => void runSelectedAction('delete', pendingDelete.map(item => item.id))} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{acting ? 'মুছছে...' : 'নিশ্চিত করে মুছুন'}</button></div>
        </section>
      </div>}
    </section>
  );
};

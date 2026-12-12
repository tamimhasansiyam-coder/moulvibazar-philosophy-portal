import React, { useEffect, useState } from 'react';
import { আর্কাইভ, Pencil, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type AcademicSession = { id: string; session_name: string; is_active: boolean };
export const AcademicSessionManagement: React.FC = () => {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [name, setName] = useState('');
  const [editingId, setসম্পাদনাingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionMode, setSelectionMode] = useState<'edit' | 'archive' | 'delete' | null>(null);
  const [acting, setActing] = useState(false);
  const [showআর্কাইভd, setShowআর্কাইভd] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const refresh = async () => {
    try {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      const { data, error: queryError } = await supabase.from('academic_sessions').select('id,session_name,is_active').order('session_name', { ascending: false });
      if (queryError) throw queryError;
      setSessions((data || []) as AcademicSession[]);
      setSelectedIds([]);
      setSelectionMode(null);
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
      setName(''); setসম্পাদনাingId(null);
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const runSelectedAction = async (kind: 'archive' | 'restore' | 'delete') => {
    if (!supabase || acting || selectedIds.length === 0) return;
    const message = kind === 'delete'
      ? selectedIds.length === 1
        ? 'এই সেশন স্থায়ীভাবে মুছবেন? কোনো একাডেমিক রেকর্ড যুক্ত থাকলে সিস্টেম মুছতে দেবে না।'
        : selectedIds.length + 'টি সেশন স্থায়ীভাবে মুছবেন? কোনো একাডেমিক রেকর্ড যুক্ত থাকলে সংশ্লিষ্ট সেশন মুছতে দেওয়া হবে না।'
      : kind === 'archive'
        ? selectedIds.length + 'টি সেশন আর্কাইভ করবেন? বিদ্যমান রেকর্ড অক্ষত থাকবে।'
        : selectedIds.length + 'টি সেশন পুনরুদ্ধার করবেন?';
    if (!window.confirm(message)) return;
    setActing(true); setError('');
    try {
      for (const id of selectedIds) {
        const { error: actionError } = await supabase.rpc('manage_academic_session', { p_action: kind, p_session_id: id });
        if (actionError) throw actionError;
      }
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'সেশন পরিবর্তন করা যায়নি।');
      await refresh();
    } finally { setActing(false); }
  };

  const editSelected = () => {
    if (selectedIds.length !== 1 || showআর্কাইভd) return;
    const item = visible.find((session) => session.id === selectedIds[0]);
    if (!item) return;
    setসম্পাদনাingId(item.id); setName(item.session_name); setSelectedIds([]); setSelectionMode(null);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const visible = sessions.filter((item) => showআর্কাইভd ? !item.is_active : item.is_active);
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900">সেশন ব্যবস্থাপনা</h2>
          <p className="text-xs text-stone-500 mt-1">শিক্ষাবর্ষ ও সেশন পরিচালনা করুন।</p>
        </div>
        <button type="button" onClick={() => setShowআর্কাইভd(v => !v)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-900/40">
          {showআর্কাইভd ? 'সক্রিয় সেশন দেখুন' : 'আর্কাইভ সেশন দেখুন'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}
      <form onSubmit={save} className="flex flex-col sm:flex-row justify-center gap-2">
        <input required maxLength={40} value={name} onChange={e => setName(e.target.value)}
          placeholder="যেমন: ২০২৩-২০২৪" className="flex-1 rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
        <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'সেশন যোগ করুন'}
        </button>
        {editingId && <button type="button" onClick={() => { setসম্পাদনাingId(null); setName(''); }} className="rounded-lg border border-stone-300 px-3 py-2 text-xs"><X className="inline w-4 h-4" /> বাতিল</button>}
      </form>
      {loading ? <p className="text-center text-xs text-stone-500 p-5">সেশন লোড হচ্ছে...</p> : visible.length === 0 ?
        <p className="text-center text-xs text-stone-500 p-5 border border-dashed rounded-lg">কোনো সেশন নেই।</p> :
        <div className="space-y-3">
          {!selectionMode ? <div className="flex flex-wrap items-center justify-center gap-2">
            {!showআর্কাইভd && <button type="button" onClick={()=>{setSelectedIds([]);setSelectionMode('edit');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/70 dark:focus-visible:ring-offset-stone-950"><Pencil className="mr-1 inline h-3.5 w-3.5"/>সম্পাদনা</button>}
            <button type="button" onClick={()=>{setSelectedIds([]);setSelectionMode('archive');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/60 dark:focus-visible:ring-offset-stone-950">{showআর্কাইভd ? <RotateCcw className="mr-1 inline h-3.5 w-3.5"/> : <আর্কাইভ className="mr-1 inline h-3.5 w-3.5"/>}{showআর্কাইভd ? 'পুনরুদ্ধার' : 'আর্কাইভ'}</button>
            <button type="button" onClick={()=>{setSelectedIds([]);setSelectionMode('delete');}} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/60 dark:focus-visible:ring-offset-stone-950"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>মুছুন</button>
          </div> : <div className="rounded-lg bg-stone-50 p-3 space-y-2 dark:bg-stone-900/60">
            <div className="flex flex-col items-center justify-center gap-2 text-center"><span className="text-xs font-medium text-stone-600 dark:text-stone-300">{selectedIds.length} selected · {selectionMode==='edit' ? 'একটি সেশন নির্বাচন করুন' : selectionMode==='delete' ? 'মুছে ফেলার জন্য সেশন নির্বাচন করুন' : showআর্কাইভd ? 'পুনরুদ্ধারের জন্য সেশন নির্বাচন করুন' : 'আর্কাইভের জন্য সেশন নির্বাচন করুন'}</span>
              <button type="button" disabled={!selectedIds.length || acting || (selectionMode==='edit' && selectedIds.length!==1)} onClick={()=>selectionMode==='edit' ? editSelected() : void runSelectedAction(selectionMode==='delete' ? 'delete' : showআর্কাইভd ? 'restore' : 'archive')} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{selectionMode==='edit' ? 'নির্বাচিত সেশন সম্পাদনা' : selectionMode==='delete' ? 'নির্বাচিত সেশন মুছুন' : showআর্কাইভd ? 'নির্বাচিত সেশন পুনরুদ্ধার' : 'নির্বাচিত সেশন আর্কাইভ'}</button>
              <button type="button" onClick={()=>{setSelectionMode(null);setSelectedIds([]);}} className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 dark:border-stone-700 dark:text-stone-200">বাতিল</button>
            </div>
          </div>}
          <div className="grid gap-2">{visible.map(item => <div key={item.id} className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${selectedIds.includes(item.id) ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/20' : 'border-stone-200'}`}>
            {selectionMode && <input type="checkbox" aria-label={`Select ${item.session_name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelected(item.id)} className="h-4 w-4 accent-emerald-700"/>}
            <strong className="text-sm text-stone-800 dark:text-stone-100">{item.session_name}</strong>
          </div>)}</div>
        </div>}
    </section>
  );
};

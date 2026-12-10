import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive, CalendarDays, Clock3, FileText, Pencil, Plus,
  RotateCcw, Save, Star, Trash2, Users, X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase/client';

type AcademicSession = {
  id: string;
  session_name: string;
  is_active: boolean;
  available_years: number[];
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  is_current: boolean;
};

type SessionForm = {
  session_name: string;
  available_years: number[];
  start_date: string;
  end_date: string;
  notes: string;
  is_current: boolean;
};

const YEAR_OPTIONS = [
  { value: 1, label: '১ম বর্ষ' },
  { value: 2, label: '২য় বর্ষ' },
  { value: 3, label: '৩য় বর্ষ' },
  { value: 4, label: '৪র্থ বর্ষ' },
];

const emptyForm: SessionForm = {
  session_name: '',
  available_years: [1, 2, 3, 4],
  start_date: '',
  end_date: '',
  notes: '',
  is_current: false,
};

const formatDate = (value: string | null) => {
  if (!value) return 'নির্ধারিত নয়';
  return new Date(value + 'T00:00:00').toLocaleDateString('bn-BD', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
};

export const AcademicSessionManagement: React.FC = () => {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [form, setForm] = useState<SessionForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [extendedSchema, setExtendedSchema] = useState(true);

  const refresh = async () => {
    try {
      if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
      let { data, error: queryError } = await supabase
        .from('academic_sessions')
        .select('id,session_name,is_active,available_years,start_date,end_date,notes,is_current')
        .order('session_name', { ascending: false });
      if (queryError && /available_years|start_date|end_date|notes|is_current|schema cache/i.test(queryError.message)) {
        setExtendedSchema(false);
        const legacy = await supabase.from('academic_sessions')
          .select('id,session_name,is_active')
          .order('session_name', { ascending: false });
        data = (legacy.data || []).map((item: any) => ({
          ...item, available_years: [1, 2, 3, 4], start_date: null, end_date: null, notes: null, is_current: false,
        })) as any;
        queryError = legacy.error;
      } else if (!queryError) {
        setExtendedSchema(true);
      }
      if (queryError) throw queryError;
      setSessions((data || []).map((item: any) => ({
        ...item,
        available_years: (item.available_years || [1, 2, 3, 4]).map(Number),
      })) as AcademicSession[]);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'সেশন তালিকা লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const activeSessions = useMemo(() => sessions.filter((item) => item.is_active), [sessions]);
  const currentSession = activeSessions.find((item) => item.is_current);
  const availableYearCount = activeSessions.reduce((total, item) => total + item.available_years.length, 0);
  const visibleSessions = sessions.filter((item) => showArchived ? !item.is_active : item.is_active);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    if (!form.session_name.trim()) {
      setError('সেশনের নাম লিখুন।');
      return;
    }
    if (form.available_years.length === 0) {
      setError('সেশনের জন্য অন্তত একটি বর্ষ নির্বাচন করুন।');
      return;
    }
    if (form.start_date && form.end_date && form.start_date > form.end_date) {
      setError('শেষের তারিখ শুরুর তারিখের পরে হতে হবে।');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: saveError } = extendedSchema
        ? await supabase.rpc('manage_academic_session_v2', {
            p_action: 'save', p_session_id: editingId, p_session_name: form.session_name.trim(),
            p_available_years: form.available_years, p_start_date: form.start_date || null,
            p_end_date: form.end_date || null, p_notes: form.notes.trim() || null, p_is_current: form.is_current,
          })
        : await supabase.rpc('manage_academic_session', {
            p_action: 'save', p_session_id: editingId, p_session_name: form.session_name.trim(),
          });
      if (saveError) throw saveError;
      resetForm();
      setNotice('সেশনের তথ্য সংরক্ষণ করা হয়েছে।');
      await refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'সেশন সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: AcademicSession) => {
    setEditingId(item.id);
    setForm({
      session_name: item.session_name,
      available_years: item.available_years,
      start_date: item.start_date || '',
      end_date: item.end_date || '',
      notes: item.notes || '',
      is_current: item.is_current,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const action = async (kind: 'archive' | 'restore' | 'delete', item: AcademicSession) => {
    if (!supabase) return;
    const prompt = kind === 'delete'
      ? 'এই সেশন স্থায়ীভাবে মুছবেন? শিক্ষার্থী বা কোর্স অফারিং যুক্ত থাকলে মুছতে দেওয়া হবে না।'
      : kind === 'archive' ? 'সেশনটি Archive করবেন? পুরোনো শিক্ষার্থী ও একাডেমিক ইতিহাস অক্ষত থাকবে।'
      : 'সেশনটি আবার সক্রিয় করবেন?';
    if (!window.confirm(prompt)) return;
    setError('');
    setNotice('');
    try {
      const { error: actionError } = extendedSchema
        ? await supabase.rpc('manage_academic_session_v2', { p_action: kind, p_session_id: item.id })
        : await supabase.rpc('manage_academic_session', { p_action: kind, p_session_id: item.id });
      if (actionError) throw actionError;
      if (editingId === item.id) resetForm();
      setNotice(kind === 'delete' ? 'সেশন মুছে ফেলা হয়েছে।' : kind === 'archive' ? 'সেশন আর্কাইভ করা হয়েছে।' : 'সেশন আবার সক্রিয় হয়েছে।');
      await refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'সেশন পরিবর্তন করা যায়নি।');
    }
  };

  const toggleYear = (year: number) => {
    setForm((previous) => ({
      ...previous,
      available_years: previous.available_years.includes(year)
        ? previous.available_years.filter((item) => item !== year)
        : [...previous.available_years, year].sort(),
    }));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="border-b border-stone-200 pb-4">
        <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
          <CalendarDays className="w-6 h-6 text-emerald-800" />
          সেশন ব্যবস্থাপনা
        </h1>
        <p className="text-xs text-stone-500 mt-1">
          জাতীয় বিশ্ববিদ্যালয়ের ভর্তি সেশন, সংশ্লিষ্ট বর্ষ, সময়সীমা ও বর্তমান সেশন পরিচালনা করুন।
        </p>
      </header>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-stone-500"><span>সক্রিয় সেশন</span><CalendarDays className="w-4 h-4 text-emerald-800" /></div>
          <div className="mt-2 text-2xl font-bold text-stone-900">{activeSessions.length.toLocaleString('bn-BD')}</div>
          <p className="text-[11px] text-stone-500 mt-1">চলমান ও নিবন্ধনযোগ্য সেশন</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-stone-500"><span>বর্ষ বরাদ্দ</span><Users className="w-4 h-4 text-emerald-800" /></div>
          <div className="mt-2 text-2xl font-bold text-stone-900">{availableYearCount.toLocaleString('bn-BD')}</div>
          <p className="text-[11px] text-stone-500 mt-1">সক্রিয় সেশনগুলোর মোট বর্ষ-সংযোগ</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-stone-500"><span>বর্তমান সেশন</span><Star className="w-4 h-4 text-amber-600" /></div>
          <div className="mt-2 text-lg font-bold text-stone-900">{currentSession?.session_name || 'নির্ধারণ করা হয়নি'}</div>
          <p className="text-[11px] text-stone-500 mt-1">একটি সেশনকে বর্তমান হিসেবে চিহ্নিত করুন</p>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              {editingId ? <Pencil className="w-4 h-4 text-emerald-800" /> : <Plus className="w-4 h-4 text-emerald-800" />}
              {editingId ? 'সেশন সম্পাদনা' : 'নতুন সেশন যুক্ত করুন'}
            </h2>
            <p className="text-xs text-stone-500 mt-1">প্রতিটি সেশনে কোন কোন বর্ষে ভর্তি ও কোর্স অফারিং চলবে তা নির্ধারণ করুন।</p>
          </div>
          {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800"><X className="w-4 h-4" /> বাতিল</button>}
        </div>

        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-stone-700 space-y-1">
              সেশনের নাম *
              <input required maxLength={40} value={form.session_name}
                onChange={(event) => setForm((previous) => ({ ...previous, session_name: event.target.value }))}
                placeholder="যেমন: ২০২৩-২০২৪"
                className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
            </label>
            <div className="rounded-lg border border-stone-200 p-3">
              <p className="text-xs font-medium text-stone-700 mb-2">সেশনের বর্ষসমূহ *</p>
              <div className="grid grid-cols-2 gap-2">
                {YEAR_OPTIONS.map((year) => (
                  <label key={year.value} className="flex items-center gap-2 rounded-md bg-stone-50 px-2.5 py-2 text-xs text-stone-700">
                    <input type="checkbox" checked={form.available_years.includes(year.value)} onChange={() => toggleYear(year.value)} className="accent-emerald-800" />
                    {year.label}
                  </label>
                ))}
              </div>
            </div>
            <label className="text-xs font-medium text-stone-700 space-y-1">
              সেশন শুরুর তারিখ
              <input type="date" value={form.start_date} onChange={(event) => setForm((previous) => ({ ...previous, start_date: event.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="text-xs font-medium text-stone-700 space-y-1">
              সেশন শেষের তারিখ
              <input type="date" value={form.end_date} onChange={(event) => setForm((previous) => ({ ...previous, end_date: event.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
            </label>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <input type="checkbox" checked={form.is_current} onChange={(event) => setForm((previous) => ({ ...previous, is_current: event.target.checked }))} className="mt-0.5 accent-amber-700" />
            <span><strong className="block">বর্তমান সেশন হিসেবে নির্ধারণ করুন</strong>এটি চালু করলে আগের বর্তমান সেশনটি স্বয়ংক্রিয়ভাবে সাধারণ সক্রিয় সেশনে পরিণত হবে।</span>
          </label>

          <label className="block text-xs font-medium text-stone-700 space-y-1">
            সেশন সম্পর্কিত নোট
            <textarea rows={2} maxLength={1000} value={form.notes}
              onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
              placeholder="যেমন: ভর্তি কার্যক্রম, বিশেষ নির্দেশনা বা প্রশাসনিক নোট"
              className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          </label>

          <div className="flex flex-col sm:flex-row gap-2 border-t border-stone-100 pt-4">
            <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
              <Save className="w-4 h-4" /> {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'সেশন তৈরি করুন'}
            </button>
            {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-stone-300 px-4 py-2.5 text-xs text-stone-600">বাতিল</button>}
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900">{showArchived ? 'আর্কাইভ করা সেশন' : 'সক্রিয় সেশনসমূহ'}</h2>
            <p className="text-xs text-stone-500 mt-1">সেশন আর্কাইভ করলে শিক্ষার্থী ও একাডেমিক ইতিহাস মুছে যাবে না।</p>
          </div>
          <button type="button" onClick={() => setShowArchived((value) => !value)} className="text-xs font-semibold text-emerald-800 underline underline-offset-2">
            {showArchived ? 'সক্রিয় সেশন দেখুন' : 'আর্কাইভ সেশন দেখুন'}
          </button>
        </div>

        {loading ? <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">সেশন লোড হচ্ছে...</div>
          : visibleSessions.length === 0 ? <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <CalendarDays className="w-7 h-7 mx-auto text-stone-400" />
            <p className="mt-2 text-sm font-semibold text-stone-700">এখনো কোনো {showArchived ? 'আর্কাইভ করা' : 'সক্রিয়'} সেশন নেই</p>
            <p className="mt-1 text-xs text-stone-500">উপরের ফরম থেকে প্রথম সেশনটি যুক্ত করুন।</p>
          </div>
          : <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleSessions.map((item) => (
              <article key={item.id} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-stone-900">{item.session_name}</h3>
                      {item.is_current && item.is_active && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800"><Star className="w-3 h-3" /> বর্তমান</span>}
                      {!item.is_active && <span className="rounded-full bg-stone-100 px-2 py-1 text-[10px] text-stone-600">আর্কাইভ</span>}
                    </div>
                    <p className="text-[11px] text-stone-500 mt-1">{item.available_years.length}টি বর্ষ সক্রিয়</p>
                  </div>
                  <CalendarDays className="w-5 h-5 shrink-0 text-emerald-800" />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {YEAR_OPTIONS.filter((year) => item.available_years.includes(year.value)).map((year) => (
                    <span key={year.value} className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800">{year.label}</span>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-600">
                  <div className="rounded-lg bg-stone-50 p-2"><span className="flex items-center gap-1 text-stone-400"><Clock3 className="w-3 h-3" /> শুরু</span><strong className="block mt-1 font-medium text-stone-700">{formatDate(item.start_date)}</strong></div>
                  <div className="rounded-lg bg-stone-50 p-2"><span className="flex items-center gap-1 text-stone-400"><Clock3 className="w-3 h-3" /> শেষ</span><strong className="block mt-1 font-medium text-stone-700">{formatDate(item.end_date)}</strong></div>
                </div>

                {item.notes && <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-600"><FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" />{item.notes}</p>}

                <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
                  {!showArchived && <button type="button" onClick={() => startEdit(item)} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-xs text-stone-700"><Pencil className="w-3.5 h-3.5" /> সম্পাদনা</button>}
                  {showArchived
                    ? <button type="button" onClick={() => void action('restore', item)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-2 text-xs text-emerald-800"><RotateCcw className="w-3.5 h-3.5" /> Restore</button>
                    : <button type="button" onClick={() => void action('archive', item)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-2 text-xs text-amber-800"><Archive className="w-3.5 h-3.5" /> Archive</button>}
                  <button type="button" onClick={() => void action('delete', item)} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-2 text-xs text-rose-800"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                </div>
              </article>
            ))}
          </div>}
      </section>
    </div>
  );
};

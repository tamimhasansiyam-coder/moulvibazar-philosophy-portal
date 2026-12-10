import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';

type Props = {
  value: string;
  onAvailableYearsChange?: (years: number[]) => void;
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
  includeAll?: boolean;
  allLabel?: string;
  placeholder?: string;
  disabled?: boolean;
};

type SessionOption = { id: string; session_name: string; available_years: number[] };

export const AcademicSessionSelect: React.FC<Props> = ({
  value, onChange, onAvailableYearsChange, className = 'w-full rounded-lg border border-stone-300 px-3 py-2 text-xs bg-white',
  required = false, includeAll = false, allLabel = 'সকল সেশন',
  placeholder = 'সেশন নির্বাচন করুন', disabled = false,
}) => {
  const [options, setOptions] = useState<SessionOption[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSessions = async (isCancelled: () => boolean = () => false) => {
    setLoading(true);
    setLoadError('');
    if (!supabase) {
      if (!isCancelled()) setLoadError('সার্ভারের সঙ্গে সংযোগ পাওয়া যায়নি।');
      if (!isCancelled()) setLoading(false);
      return;
    }
    try {
      let { data, error } = await supabase.from('academic_sessions')
        .select('id,session_name,available_years').eq('is_active', true).order('session_name', { ascending: false });
      if (error && /available_years|schema cache|column/i.test(error.message)) {
        const legacy = await supabase.from('academic_sessions')
          .select('id,session_name').eq('is_active', true).order('session_name', { ascending: false });
        data = (legacy.data || []).map((item: any) => ({ ...item, available_years: [1, 2, 3, 4] })) as any;
        error = legacy.error;
      }
      if (isCancelled()) return;
      if (error) {
        setOptions([]);
        setLoadError('সেশন তালিকা আনা যায়নি: ' + error.message);
      } else {
        const sessions = (data || []).map((item: any) => ({
          ...item,
          available_years: (item.available_years || [1, 2, 3, 4]).map(Number),
        })) as SessionOption[];
        setOptions(sessions);
        const selected = sessions.find((item) => item.session_name === value);
        if (selected) onAvailableYearsChange?.(selected.available_years);
      }
    } catch (error) {
      if (!isCancelled()) {
        setOptions([]);
        setLoadError(error instanceof Error ? error.message : 'সেশন তালিকা আনার সময় সংযোগ বিচ্ছিন্ন হয়েছে।');
      }
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void loadSessions(() => cancelled);
    return () => { cancelled = true; };
  }, []);

  const currentExists = options.some((item) => item.session_name === value);
  return (
    <div className="min-w-0">
      <select required={required} disabled={disabled} value={value}
        onChange={(event) => {
          const selected = options.find((item) => item.session_name === event.target.value);
          onChange(event.target.value);
          onAvailableYearsChange?.((selected?.available_years || [1, 2, 3, 4]).map(Number));
        }} className={className}>
        <option value="">{includeAll ? allLabel : placeholder}</option>
        {value && !currentExists && <option value={value}>{value}</option>}
        {options.map((item) => <option key={item.id} value={item.session_name}>{item.session_name}</option>)}
      </select>
      {loading && <p className="mt-1 text-[10px] text-stone-500">সেশন তালিকা লোড হচ্ছে...</p>}
      {loadError && <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-rose-700"><span>{loadError}</span><button type="button" onClick={() => void loadSessions()} className="font-semibold underline underline-offset-2">আবার চেষ্টা করুন</button></div>}
      {!loading && !loadError && options.length === 0 && <p className="mt-1 text-[10px] text-stone-500">এখনো কোনো সক্রিয় সেশন যোগ করা হয়নি। শিক্ষক বা বিভাগীয় প্রধান সেশন ব্যবস্থাপনা থেকে সেশন যোগ করতে পারবেন।</p>}
    </div>
  );
};

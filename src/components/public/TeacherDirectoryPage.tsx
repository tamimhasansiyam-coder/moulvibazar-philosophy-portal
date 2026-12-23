import React, { useEffect, useState } from 'react';
import { GraduationCap, RefreshCw, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { toBengaliNumber } from '../../lib/utils/bengali';

type PublicTeacher = {
  id: string;
  full_name: string;
  designation: string;
  academic_qualification: string;
  photo_url: string | null;
  bio: string | null;
  specialization?: string | null;
  research_interests?: string | null;
  office_hours?: string | null;
  public_phone?: string | null;
  public_email?: string | null;
};

const getTeacherInitials = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => Array.from(part)[0] || '').join('').toLocaleUpperCase();

const TeacherAvatar: React.FC<{ teacher: PublicTeacher }> = ({ teacher }) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [teacher.photo_url]);

  if (teacher.photo_url && !imageFailed) {
    return (
      <img
        src={teacher.photo_url}
        alt={teacher.full_name}
        loading="lazy"
        onError={() => setImageFailed(true)}
        className="h-20 w-20 shrink-0 rounded-2xl border border-stone-200 object-cover dark:border-stone-700"
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${teacher.full_name} — ছবি নেই`}
      className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-lg font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
    >
      {getTeacherInitials(teacher.full_name) || 'শি'}
    </div>
  );
};

export const TeacherDirectoryPage: React.FC = () => {
  const [teachers, setTeachers] = useState<PublicTeacher[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let mounted = true;

    const loadTeachers = async () => {
      if (!supabase) {
        setStatus('error');
        return;
      }

      setStatus('loading');
      const { data, error } = await supabase
        .from('teachers')
        .select('id,full_name,designation,academic_qualification,photo_url,bio')
        .eq('is_active', true)
        .order('display_order')
        .order('full_name');

      if (!mounted) return;
      if (error) {
        setStatus('error');
        return;
      }

      setTeachers((data || []) as PublicTeacher[]);
      setStatus('ready');
    };

    void loadTeachers().catch(() => {
      if (mounted) setStatus('error');
    });

    return () => {
      mounted = false;
    };
  }, [reloadKey]);

  return (
    <div className="mx-auto min-h-[60vh] max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-3 border-b border-stone-200 pb-5 dark:border-stone-700">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          <Users className="h-4 w-4" />
          দর্শন বিভাগ
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif-bn text-2xl font-bold text-stone-900 sm:text-3xl dark:text-white">শিক্ষক পরিচিতি</h1>
            <p className="mt-2 text-sm leading-6 text-stone-600 dark:text-stone-300">
              মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগের সকল সক্রিয় শিক্ষকের পরিচয়, পদবি ও শিক্ষাগত যোগ্যতা।
            </p>
          </div>
          {status === 'ready' && (
            <span className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
              মোট {toBengaliNumber(teachers.length)} জন শিক্ষক
            </span>
          )}
        </div>
      </header>

      {status === 'loading' && (
        <div role="status" aria-live="polite" className="rounded-2xl border border-stone-200 bg-white px-4 py-12 text-center text-sm text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300">
          শিক্ষকদের তথ্য লোড হচ্ছে…
        </div>
      )}

      {status === 'error' && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-8 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">শিক্ষকদের তথ্য লোড করা যায়নি।</p>
          <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।</p>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            <RefreshCw className="h-4 w-4" />
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {status === 'ready' && teachers.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-12 text-center dark:border-stone-700 dark:bg-stone-900">
          <GraduationCap className="mx-auto h-9 w-9 text-stone-400" />
          <p className="mt-3 text-sm font-medium text-stone-700 dark:text-stone-200">এখনো কোনো সক্রিয় শিক্ষকের পরিচিতি প্রকাশ করা হয়নি।</p>
        </div>
      )}

      {status === 'ready' && teachers.length > 0 && (
        <section aria-label="সকল সক্রিয় শিক্ষকের তালিকা" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teachers.map((teacher) => (
            <article key={teacher.id} className="flex h-full flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-700 dark:bg-stone-900">
              <div className="flex items-center gap-3">
                <TeacherAvatar teacher={teacher} />
                <div className="min-w-0">
                  <h2 className="break-words font-serif-bn text-base font-bold leading-6 text-stone-900 dark:text-white">{teacher.full_name}</h2>
                  <p className="mt-1 text-xs leading-5 text-emerald-800 dark:text-emerald-300">{teacher.designation || 'পদবি উল্লেখ নেই'}</p>
                  {teacher.academic_qualification && (
                    <p className="mt-1 text-xs leading-5 text-stone-600 dark:text-stone-300">{teacher.academic_qualification}</p>
                  )}
                </div>
              </div>
              {teacher.specialization && (
                <p className="mt-3 text-xs leading-6 text-stone-600 dark:text-stone-300"><span className="font-semibold text-stone-800 dark:text-stone-100">বিশেষায়িত বিষয়: </span>{teacher.specialization}</p>
              )}
              {teacher.research_interests && (
                <p className="mt-2 text-xs leading-6 text-stone-600 dark:text-stone-300"><span className="font-semibold text-stone-800 dark:text-stone-100">গবেষণার আগ্রহ: </span>{teacher.research_interests}</p>
              )}
              {teacher.bio && (
                <p className="mt-2 whitespace-pre-line text-xs leading-6 text-stone-600 dark:text-stone-400">{teacher.bio}</p>
              )}
              {teacher.office_hours && (
                <p className="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <span className="font-semibold">সাক্ষাতের সময়: </span>{teacher.office_hours}
                </p>
              )}
              {(teacher.public_phone || teacher.public_email) && (
                <div className="mt-3 border-t border-stone-100 pt-3 text-xs leading-5 text-stone-600 dark:border-stone-700 dark:text-stone-300">
                  <p className="font-semibold text-stone-800 dark:text-stone-100">অনুমোদিত অফিসিয়াল যোগাযোগ</p>
                  {teacher.public_phone && <p>ফোন: {teacher.public_phone}</p>}
                  {teacher.public_email && <p className="break-all">ইমেইল: {teacher.public_email}</p>}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
};

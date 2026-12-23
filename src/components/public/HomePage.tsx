import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile, Notice, ClassRoutine, StudyMaterial } from '../../types';
import { 
  formatBengaliDate, 
  toBengaliNumber, 
  formatBengaliPercent 
} from '../../lib/utils/bengali';
import { 
  GraduationCap, 
  BookOpen, 
  Calendar, 
  Bell, 
  CheckCircle, 
  FileText, 
  ArrowRight, 
  ShieldCheck, 
  Clock, 
  Download 
} from 'lucide-react';


type TeacherCardData = {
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

const TeacherAvatar: React.FC<{ name: string; photoUrl: string | null; size?: 'small' | 'large' }> = ({
  name, photoUrl, size = 'small',
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const dimensions = size === 'large' ? 'h-20 w-20 text-xl' : 'h-16 w-16 text-base';

  useEffect(() => setImageFailed(false), [photoUrl]);

  if (photoUrl && !imageFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        loading="lazy"
        onError={() => setImageFailed(true)}
        className={`${dimensions} shrink-0 rounded-2xl border border-stone-200 object-cover dark:border-stone-700`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${name} — ছবি নেই`}
      className={`${dimensions} flex shrink-0 items-center justify-center rounded-2xl bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200`}
    >
      {getTeacherInitials(name) || 'শি'}
    </div>
  );
};

const TeacherAdditionalDetails: React.FC<{ teacher: TeacherCardData }> = ({ teacher }) => (
  <div className="mt-3 space-y-2 text-xs leading-5 text-stone-600 dark:text-stone-300">
    {teacher.specialization && <p><span className="font-semibold">বিশেষায়িত বিষয়: </span>{teacher.specialization}</p>}
    {teacher.research_interests && <p><span className="font-semibold">গবেষণার আগ্রহ: </span>{teacher.research_interests}</p>}
    {teacher.office_hours && <p><span className="font-semibold">সাক্ষাতের সময়: </span>{teacher.office_hours}</p>}
    {(teacher.public_phone || teacher.public_email) && (
      <div className="border-t border-stone-100 pt-2 dark:border-stone-700">
        <p className="font-semibold text-stone-700 dark:text-stone-200">অনুমোদিত অফিসিয়াল যোগাযোগ</p>
        {teacher.public_phone && <p>ফোন: {teacher.public_phone}</p>}
        {teacher.public_email && <p className="break-all">ইমেইল: {teacher.public_email}</p>}
      </div>
    )}
  </div>
);

interface HomePageProps {
  currentUser: UserProfile | null;
  onNavigate: (view: string) => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onSelectNotice: (id: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  currentUser,
  onNavigate,
  onOpenLogin,
  onOpenRegister,
  onSelectNotice,
}) => {
  const [headOfDepartment, setHeadOfDepartment] = useState('বিভাগীয় প্রধান');
  const [minAttendanceThreshold, setMinAttendanceThreshold] = useState<number | null>(null);
  const [teacherDirectory, setTeacherDirectory] = useState<TeacherCardData[]>([]);
  const [teacherDirectoryStatus, setTeacherDirectoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [noticeCount, setNoticeCount] = useState(0);
  const [routines, setRoutines] = useState<ClassRoutine[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [registeredStudentCount, setRegisteredStudentCount] = useState(0);
  const [courseCount, setCourseCount] = useState(0);
  const [completedSessionCount, setCompletedSessionCount] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    const refreshHomeData = async () => {
      try {
        const [statsResult, noticeResult, noticeCountResult, routineResult, materialResult, teachersResult] = await Promise.all([
          supabase!.rpc('get_public_portal_stats'),
          supabase!.from('notices').select('*').eq('publication_status', 'published').order('created_at', { ascending: false }).limit(3),
          supabase!.from('notices').select('id', { count: 'exact', head: true }).eq('publication_status', 'published'),
          supabase!.from('class_routines').select('*').eq('is_published', true).order('day_of_week').order('start_time').limit(4),
          supabase!.from('study_materials').select('*').eq('is_published', true).order('created_at', { ascending: false }).limit(3),
          supabase!.from('teachers')
            .select('id,full_name,designation,academic_qualification,photo_url,bio')
            .eq('is_active', true)
            .order('display_order')
            .order('full_name'),
        ]);
        if (!mounted) return;

        if (!statsResult.error && statsResult.data) {
          const stats = statsResult.data as {
            active_student_count?: number;
            course_count?: number;
            completed_session_count?: number;
            head_of_department?: string;
            min_attendance_threshold?: number;
          };
          setRegisteredStudentCount(Number(stats.active_student_count || 0));
          setCourseCount(Number(stats.course_count || 0));
          setCompletedSessionCount(Number(stats.completed_session_count || 0));
          if (stats.head_of_department) setHeadOfDepartment(stats.head_of_department);
          if (typeof stats.min_attendance_threshold === 'number') setMinAttendanceThreshold(stats.min_attendance_threshold);
        }
        if (!noticeResult.error) setNotices((noticeResult.data || []) as Notice[]);
        if (!noticeCountResult.error) setNoticeCount(noticeCountResult.count || 0);
        if (!routineResult.error) setRoutines((routineResult.data || []) as ClassRoutine[]);
        if (!materialResult.error) setMaterials((materialResult.data || []) as StudyMaterial[]);
        if (teachersResult.error) {
          setTeacherDirectoryStatus('error');
        } else {
          setTeacherDirectory((teachersResult.data || []) as typeof teacherDirectory);
          setTeacherDirectoryStatus('ready');
        }
      } catch {
        if (mounted) setTeacherDirectoryStatus('error');
      }
    };

    void refreshHomeData();
    const statsChannel = supabase.channel('public:portal-stats')
      .on('broadcast', { event: 'portal_stats_changed' }, () => { void refreshHomeData(); })
      .subscribe();

    const channel = supabase.channel('public-homepage-live-data')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, () => { void refreshHomeData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_routines' }, () => { void refreshHomeData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_materials' }, () => { void refreshHomeData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_settings' }, () => { void refreshHomeData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, () => { void refreshHomeData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_sessions' }, () => { void refreshHomeData(); })
      .subscribe();

    // Realtime is the primary path. A low-frequency, visibility-aware fallback
    // keeps anonymous visitor data fresh without repeatedly querying in background tabs.
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshHomeData();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const fallbackRefresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshHomeData();
    }, 120000);

    return () => {
      mounted = false;
      window.clearInterval(fallbackRefresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      void supabase!.removeChannel(channel);
      void supabase!.removeChannel(statsChannel);
    };
  }, []);



  return (
    <div className="space-y-12 pb-12">
      {/* Hero Banner Section */}
      <section className="relative bg-gradient-to-b from-stone-900 to-stone-800 text-white py-10 sm:py-12 px-4 sm:px-6 overflow-hidden border-b border-stone-700">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
        
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold font-serif-bn leading-tight tracking-tight text-emerald-300">দর্শন বিভাগ</h1>
                <p className="text-sm sm:text-base font-semibold text-stone-300">মৌলভীবাজার সরকারি কলেজ</p>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold font-serif-bn leading-tight tracking-tight">
                জ্ঞান, যুক্তি ও নীতিবিদ্যার সমন্বয়ে আধুনিক অ্যাকাডেমিক পোর্টাল
              </h2>
              <p className="text-stone-300 text-sm sm:text-base leading-relaxed max-w-2xl">
                মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগের শিক্ষার্থীদের দৈনন্দিন উপস্থিতি ট্র্যাকিং, বর্ষভিত্তিক ক্লাস রুটিন, পরীক্ষার নোটিশ এবং লেকচার শিট সমন্বয়ের প্রাতিষ্ঠানিক ডিজিটাল মাধ্যম।
              </p>

              {/* Registration and login actions are only for signed-out visitors. */}
              {!currentUser && <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="py-2.5 px-5 bg-emerald-700 hover:bg-emerald-600 text-white font-medium text-sm rounded-lg shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>নিবন্ধন করুন</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="py-2.5 px-5 bg-stone-700/80 hover:bg-stone-700 text-stone-100 border border-stone-600 font-medium text-sm rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span>লগইন করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>}
            </div>

            {/* Quick Department Facts Card */}
            <div className="lg:col-span-4 bg-stone-800/90 border border-stone-700 p-4 rounded-xl shadow-md space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-emerald-400 font-serif-bn border-b border-stone-700 pb-2 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>বিভাগীয় সারসংক্ষেপ</span>
              </h3>
              
              <div className="space-y-3">
                <div className="flex justify-between items-center py-1 border-b border-stone-700/50">
                  <span className="text-stone-400">বিভাগীয় প্রধান:</span>
                  <span className="font-medium text-white">{headOfDepartment}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-700/50">
                  <span className="text-stone-400">নিবন্ধিত শিক্ষার্থী:</span>
                  <span className="font-semibold text-emerald-400 text-sm">
                    {toBengaliNumber(registeredStudentCount)} জন
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-700/50">
                  <span className="text-stone-400">অ্যাকাডেমিক কোর্স:</span>
                  <span className="font-medium text-white">{toBengaliNumber(courseCount)} টি</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-700/50">
                  <span className="text-stone-400">সম্পন্ন ক্লাস সেশন:</span>
                  <span className="font-medium text-white">{toBengaliNumber(completedSessionCount)} টি</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-stone-400">বাধ্যতামূলক উপস্থিতি:</span>
                  <span className="font-semibold text-amber-400">
                    ন্যূনতম {minAttendanceThreshold === null ? 'লোড হচ্ছে' : formatBengaliPercent(minAttendanceThreshold)}
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-stone-400 bg-stone-900/60 p-2.5 rounded-lg border border-stone-800">
                জাতীয় বিশ্ববিদ্যালয়ের নির্দেশনা অনুযায়ী উপস্থিতি কম হলে পরীক্ষায় অযোগ্য গণ্য হবে।
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Academic notices, routines and materials are available after login. */}
      {currentUser && <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Recent Notices (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
              <div className="flex items-center gap-2 font-bold font-serif-bn text-stone-900 text-lg sm:text-xl">
                <Bell className="w-5 h-5 text-emerald-800" />
                <h2>সর্বশেষ নোটিশসমূহ</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notices')}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 cursor-pointer"
              >
                <span>সকল নোটিশ ({toBengaliNumber(noticeCount)})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {notices.length === 0 ? (
                <div className="p-8 text-center bg-white rounded-xl border border-stone-200 text-stone-500 text-xs">
                  কোনো নোটিশ পাওয়া যায়নি
                </div>
              ) : (
                notices.map((notice) => (
                  <div
                    key={notice.id}
                    onClick={() => onSelectNotice(notice.id)}
                    className="p-4 bg-white rounded-xl border border-stone-200 hover:border-emerald-600/60 hover:shadow-xs transition-all cursor-pointer group space-y-2"
                  >
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      {notice.is_important && (
                        <>
                          <span className="font-semibold text-rose-700">জরুরি নির্দেশনা</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{formatBengaliDate(notice.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{notice.author_name}</span>
                    </div>

                    <h3 className="text-base font-bold text-stone-900 group-hover:text-emerald-900 leading-snug">
                      {notice.title}
                    </h3>

                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {notice.body}
                    </p>

                    <div className="pt-1 flex items-center justify-between text-xs font-medium text-emerald-800">
                      <span className="flex items-center gap-1">
                        বিস্তারিত পড়ুন ও মন্তব্য দেখুন
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                      {notice.attachment_name && (
                        <span className="text-stone-500 text-[11px] flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-stone-400" />
                          <span>সংযুক্তি রয়েছে</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Class Routine & Materials (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Routine Snapshot */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
                <div className="flex items-center gap-2 font-bold font-serif-bn text-stone-900 text-lg">
                  <Calendar className="w-5 h-5 text-emerald-800" />
                  <h2>সাপ্তাহিক ক্লাস রুটিন</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('routine')}
                  className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  পূর্ণ রুটিন
                </button>
              </div>

              <div className="space-y-2.5">
                {routines.map((routine) => (
                  <div
                    key={routine.id}
                    className="p-3 bg-white rounded-lg border border-stone-200 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-semibold text-stone-800">
                      <span>{routine.course_title}</span>
                      <span className="text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                        {routine.day_of_week}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-stone-500 text-[11px]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-stone-400" />
                        <span>{routine.start_time} - {routine.end_time}</span>
                      </span>
                      <span>·</span>
                      <span>{routine.room_number}</span>
                    </div>
                    <div className="text-stone-600 text-[11px]">
                      শিক্ষক: {teacherDirectory.find((teacher) => teacher.id === routine.teacher_id)?.full_name || routine.teacher_name} ({routine.semester})
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Study Materials Snapshot */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
                <div className="flex items-center gap-2 font-bold font-serif-bn text-stone-900 text-lg">
                  <BookOpen className="w-5 h-5 text-emerald-800" />
                  <h2>স্টাডি ম্যাটেরিয়াল</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('materials')}
                  className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  সকল নোট
                </button>
              </div>

              <div className="space-y-2.5">
                {materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3 bg-white rounded-lg border border-stone-200 text-xs flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-stone-800 line-clamp-1">{mat.title}</div>
                      <div className="text-[11px] text-stone-500">
                        {mat.course_title} · {mat.semester}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('materials')}
                      className="p-2 text-emerald-800 hover:bg-emerald-50 rounded-md transition-colors shrink-0"
                      title="ডাউনলোড বা দেখুন"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>}

      {/* Public department introduction */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-700 dark:bg-stone-900">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="space-y-4 p-5 sm:p-7 lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                <GraduationCap className="h-4 w-4" />
                বিভাগ পরিচিতি
              </div>
              <h2 className="font-serif-bn text-xl font-bold leading-snug text-stone-900 sm:text-2xl dark:text-white">
                মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগ
              </h2>
              <p className="text-sm leading-7 text-stone-700 dark:text-stone-300">
                মৌলভীবাজার সরকারি কলেজ সিলেট বিভাগের অন্যতম প্রাচীন ও গৌরবোজ্জ্বল সরকারি উচ্চশিক্ষা প্রতিষ্ঠান। দর্শন বিভাগে স্নাতক (সম্মান) ও স্নাতকোত্তর শ্রেণিতে জাতীয় বিশ্ববিদ্যালয়ের কারিকুলাম অনুযায়ী মানসম্মত পাঠদান নিশ্চিত করা হয়। বিভাগটি যুক্তিবোধ, মুক্তচিন্তা ও নৈতিক চরিত্র গঠনের ব্রত নিয়ে শিক্ষার্থীদের মেধা বিকাশে নিরবচ্ছিন্ন ভূমিকা পালন করছে।
              </p>
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                <div className="flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <CheckCircle className="mt-0.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <span>স্নাতক (সম্মান) ৪ বছর মেয়াদি কোর্স</span>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <CheckCircle className="mt-0.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <span>স্নাতকোত্তর ১ বছর মেয়াদি কোর্স</span>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <CheckCircle className="mt-0.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <span>সেমিনার লাইব্রেরি ও ডিজিটাল আর্কাইভ</span>
                </div>
              </div>
            </div>
            <aside className="flex flex-col justify-center gap-3 border-t border-stone-200 bg-stone-50 p-5 sm:p-7 lg:col-span-4 lg:border-l lg:border-t-0 dark:border-stone-700 dark:bg-stone-800/70">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200">
                <BookOpen className="h-6 w-6" />
              </div>
              <h3 className="font-serif-bn text-base font-bold text-stone-900 dark:text-white">শিক্ষার্থী পোর্টাল</h3>
              <p className="text-xs leading-6 text-stone-600 dark:text-stone-300">
                ক্লাসের উপস্থিতি, নোটিশ, রুটিন ও পাঠ-উপকরণ একই জায়গা থেকে দেখুন।
              </p>
              {!currentUser && (
                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  নিবন্ধন করুন
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </aside>
          </div>
        </div>
      </section>

      {/* Existing teacher directory, using only fields intended for public display. */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-5 flex flex-col gap-2 border-b border-stone-200 pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-stone-700">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">আমাদের শিক্ষকবৃন্দ</p>
            <h2 className="mt-1 font-serif-bn text-xl font-bold text-stone-900 sm:text-2xl dark:text-white">শিক্ষক পরিচিতি</h2>
            <p className="mt-1 text-xs leading-5 text-stone-600 dark:text-stone-400">দর্শন বিভাগের সক্রিয় শিক্ষকদের সংক্ষিপ্ত পরিচয়।</p>
          </div>
          <span className="text-xs text-stone-500 dark:text-stone-400">{toBengaliNumber(teacherDirectory.length)} জন শিক্ষক</span>
        </div>

        {teacherDirectoryStatus === 'loading' && (
          <div role="status" className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            শিক্ষকদের তথ্য লোড হচ্ছে…
          </div>
        )}
        {teacherDirectoryStatus === 'error' && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
            শিক্ষক পরিচিতি লোড করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।
          </div>
        )}
        {teacherDirectoryStatus === 'ready' && teacherDirectory.length === 0 && (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            এখনো কোনো সক্রিয় শিক্ষকের পরিচিতি প্রকাশ করা হয়নি।
          </div>
        )}
        {teacherDirectoryStatus === 'ready' && teacherDirectory.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teacherDirectory.slice(0, 3).map((teacher) => (
              <article key={teacher.id} className="flex h-full flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
                <div className="flex items-center gap-3">
                  <TeacherAvatar name={teacher.full_name} photoUrl={teacher.photo_url} />
                  <div className="min-w-0">
                    <h3 className="break-words font-serif-bn text-base font-bold text-stone-900 dark:text-white">{teacher.full_name}</h3>
                    <p className="mt-1 text-xs leading-5 text-emerald-800 dark:text-emerald-300">{teacher.designation || 'পদবি উল্লেখ নেই'}</p>
                    {teacher.academic_qualification && (
                      <p className="mt-1 text-xs leading-5 text-stone-600 dark:text-stone-300">{teacher.academic_qualification}</p>
                    )}
                  </div>
                </div>
                {teacher.bio && (
                  <p className="mt-3 line-clamp-3 text-xs leading-6 text-stone-600 dark:text-stone-400">{teacher.bio}</p>
                )}
                <TeacherAdditionalDetails teacher={teacher} />
              </article>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => onNavigate('teachers')}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
          >
            সকল শিক্ষক দেখুন
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
};

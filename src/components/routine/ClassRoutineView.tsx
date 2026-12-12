import React, { useEffect, useState } from 'react';
import { useBackDismiss } from '../../hooks/useBackDismiss';
import { supabase } from '../../lib/supabase/client';
import { loadAcademicWorkspace, saveClassRoutine, deleteClassRoutine } from '../../lib/academic/repository';
import { ClassRoutine, DayOfWeek, UserProfile } from '../../types';
import { AcademicSessionSelect } from '../shared/AcademicSessionSelect';
import { CourseOfferingSelect } from '../shared/CourseOfferingSelect';
import { AcademicSessionOption, CourseOffering } from '../../lib/academic/offerings';
import { toBengaliNumber } from '../../lib/utils/bengali';
import { 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  Plus, 
  Edit3, 
  Trash2, 
  X, 
  Save, 
  Filter 
} from 'lucide-react';

interface ClassRoutineViewProps {
  currentUser: UserProfile | null;
}

const DAYS: DayOfWeek[] = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শনিবার'];

export const ClassRoutineView: React.FC<ClassRoutineViewProps> = ({ currentUser }) => {
  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const [routines, setRoutines] = useState<ClassRoutine[]>([]);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [sessions, setSessions] = useState<AcademicSessionOption[]>([]);
  const [selectedOfferingSession, setSelectedOfferingSession] = useState('');
  const [selectedOfferingYear, setSelectedOfferingYear] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshWorkspace = async () => {
    try {
      const data = await loadAcademicWorkspace();
      setRoutines(data.routines);
      setOfferings(data.offerings);
      setSessions(data.sessions);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'ক্লাস রুটিন লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshWorkspace(); }, []);
  const [teachers, setTeachers] = useState<{id:string;full_name:string;designation:string}[]>([]);
  useEffect(() => {
    if (!supabase) return;
    supabase.from('teachers').select('id,full_name,designation').eq('is_active', true).order('display_order').order('full_name')
      .then(({data}) => setTeachers(data || []));
  }, []);

  const [selectedDay, setSelectedDay] = useState<string>('সকল দিন');
  const [selectedSemester, setSelectedSemester] = useState<string>('সকল সেশন');

  // Modal for admin
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeRoutineModal = useBackDismiss(isModalOpen, () => setIsModalOpen(false));
  const [editingRoutine, setEditingRoutine] = useState<ClassRoutine | null>(null);
  const [formData, setFormData] = useState({
    day_of_week: '' as DayOfWeek,
    start_time: '',
    end_time: '',
    course_code: '',
    course_title: '',
    course_offering_id: '',
    teacher_name: '',
    teacher_id: '',
    room_number: '',
    semester: '',
  });


  const filteredRoutines = routines.filter((r) => {
    if (selectedDay !== 'সকল দিন' && r.day_of_week !== selectedDay) return false;
    if (selectedSemester !== 'সকল সেশন' && (r.academic_session || r.semester) !== selectedSemester) return false;
    return true;
  });

  const handleOpenAdd = () => {
    setEditingRoutine(null);
    setSelectedOfferingSession('');
    setSelectedOfferingYear('');
    setFormData({
      day_of_week: '' as DayOfWeek,
      start_time: '',
      end_time: '',
      course_code: '',
      course_title: '',
      course_offering_id: '',
      teacher_name: '',
      teacher_id: '',
      room_number: '',
      semester: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (routine: ClassRoutine) => {
    setEditingRoutine(routine);
    const existingOffering = offerings.find((item) => item.id === routine.course_offering_id);
    setSelectedOfferingSession(existingOffering?.academic_session_id || '');
    setSelectedOfferingYear(existingOffering ? String(existingOffering.year) : '');
    setFormData({
      day_of_week: routine.day_of_week,
      start_time: routine.start_time,
      end_time: routine.end_time,
      course_code: routine.course_code,
      course_title: routine.course_title,
      course_offering_id: routine.course_offering_id || '',
      teacher_name: routine.teacher_name,
      teacher_id: routine.teacher_id || '',
      room_number: routine.room_number,
      semester: routine.semester,
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('আপনি কি এই রুটিন এন্ট্রিটি মুছে ফেলতে চান?')) return;
    try {
      await deleteClassRoutine(id);
      setRoutines((items) => items.filter((item) => item.id !== id));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'রুটিন মুছতে ব্যর্থ হয়েছে।');
    }
  };

  const handleCourseChange = (offeringId: string) => {
    const offering = offerings.find((item) => item.id === offeringId);
    setFormData((prev) => ({
      ...prev, course_offering_id: offeringId, course_code: offering?.course.code || '',
      course_title: offering?.course.title || '', semester: offering?.session.session_name || '',
    }));
  };
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.day_of_week || !formData.course_code.trim() || !formData.course_title.trim() || !formData.course_offering_id || !formData.teacher_name.trim() || !formData.start_time.trim() || !formData.end_time.trim() || !formData.room_number.trim() || !formData.semester.trim()) {
      setLoadError('সংরক্ষণের আগে দিন, কোর্স অফারিং, শিক্ষক, সময় ও স্থান পূরণ করুন।');
      return;
    }
    const selectedOffering = offerings.find((item) => item.id === formData.course_offering_id);
    if (!selectedOffering || ((!selectedOffering.is_active || !selectedOffering.session_is_active || !selectedOffering.course_is_active) && selectedOffering.id !== editingRoutine?.course_offering_id)) {
      setLoadError('সক্রিয় সেশন ও বর্ষের একটি কোর্স অফারিং নির্বাচন করুন।');
      return;
    }
    try {
      await saveClassRoutine({
        ...formData,
        teacher_id: formData.teacher_id || undefined,
        course_offering_id: formData.course_offering_id,
        semester: selectedOffering.session.session_name,
        is_published: true,
      } as Omit<ClassRoutine, 'id' | 'author_id' | 'created_at' | 'updated_at'>, editingRoutine?.id);
      await refreshWorkspace();
      closeRoutineModal();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'রুটিন সংরক্ষণ করা যায়নি।');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-emerald-800" />
            <span>সাপ্তাহিক অ্যাকাডেমিক ক্লাস রুটিন</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ · ক্লাস সময়সূচি ও কক্ষ বণ্টন
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex min-h-11 self-stretch sm:self-auto items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-gradient-to-r from-emerald-800 to-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-900/10 transition-all hover:-translate-y-0.5 hover:from-emerald-900 hover:to-emerald-800 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-emerald-600 dark:from-emerald-700 dark:to-emerald-800 dark:focus-visible:ring-offset-stone-950"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ক্লাস যুক্ত করুন</span>
          </button>
        )}
      </div>

      {loadError && <div role="alert" className="p-3 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{loadError}</div>}

      {/* Filter Tabs by Day */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
        <button
          type="button"
          onClick={() => setSelectedDay('সকল দিন')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            selectedDay === 'সকল দিন'
              ? 'bg-stone-800 text-white shadow-xs'
              : 'bg-white text-stone-700 hover:bg-stone-100 border border-stone-200'
          }`}
        >
          সকল দিন ({toBengaliNumber(routines.length)})
        </button>
        {DAYS.map((day) => {
          const count = routines.filter((r) => r.day_of_week === day).length;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedDay === day
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-white text-stone-700 hover:bg-stone-100 border border-stone-200'
              }`}
            >
              {day} ({toBengaliNumber(count)})
            </button>
          );
        })}
      </div>

      {/* Semester Filter */}
      <div className="flex items-center gap-2 text-xs">
        <span className="text-stone-500 font-medium">সেশন ফিল্টার:</span>
        <AcademicSessionSelect value={selectedSemester === 'সকল সেশন' ? '' : selectedSemester} onChange={(value) => setSelectedSemester(value || 'সকল সেশন')} includeAll className="px-2.5 py-1 border border-stone-300 rounded-md bg-white text-stone-700" />
      </div>

      {/* Routine Grid */}
      {loading ? (
        <div className="p-8 sm:p-10 text-center bg-white rounded-xl border border-stone-200 text-stone-500 text-xs">ক্লাস রুটিন লোড হচ্ছে...</div>
      ) : filteredRoutines.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500"><Calendar className="h-9 w-9 text-stone-400"/><p>নির্বাচিত দিন বা সেশনের জন্য কোনো ক্লাস পাওয়া যায়নি।</p>{isAdmin && <button type="button" onClick={handleOpenAdd} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"><Plus className="mr-1 inline h-4 w-4"/>নতুন রুটিন তৈরি করুন</button>}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRoutines.map((routine) => {
            const weekdayNames = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
            const now = new Date();
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const [startHour, startMinute] = routine.start_time.split(':').map(Number);
            const [endHour, endMinute] = routine.end_time.split(':').map(Number);
            const startMinutes = startHour * 60 + startMinute;
            const endMinutes = endHour * 60 + endMinute;
            const isLive = routine.day_of_week === weekdayNames[now.getDay()] && currentMinutes >= startMinutes && currentMinutes < endMinutes;
            return (
            <div
              key={routine.id}
              className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                    {routine.day_of_week}{isLive && <span className="inline-flex items-center gap-1 text-rose-700"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-600"/>চলমান</span>}
                  </span>
                  <span className="text-stone-500 font-mono font-medium">
                    {routine.course_code}
                  </span>
                </div>

                <h3 className="text-base font-bold text-stone-900 leading-snug">
                  {routine.course_title}
                </h3>

                <div className="text-xs text-stone-500">
                  {routine.academic_session || routine.semester}{routine.year ? ` · ${['১ম বর্ষ','২য় বর্ষ','৩য় বর্ষ','৪র্থ বর্ষ'][routine.year - 1]}` : ''}
                </div>
              </div>

              <div className="space-y-2 text-xs text-stone-600 border-t border-stone-100 pt-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span className="font-semibold text-stone-800">
                    {routine.start_time} - {routine.end_time}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span className="inline-flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-900">{(teachers.find((teacher) => teacher.id === routine.teacher_id)?.full_name || routine.teacher_name || "শি").trim().charAt(0)}</span>শিক্ষক: {teachers.find((teacher) => teacher.id === routine.teacher_id)?.full_name || routine.teacher_name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>স্থান: {routine.room_number}</span>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center justify-center gap-2 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(routine)}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                    title="সম্পাদনা"
                  >
                    <Edit3 className="w-3.5 h-3.5" /><span>সম্পাদনা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(routine.id)}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    title="মুছে ফেলুন"
                  >
                    <Trash2 className="w-3.5 h-3.5" /><span>মুছুন</span>
                  </button>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}

      {/* Routine Create/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-4 sm:p-5 border border-stone-200 my-2 sm:my-8 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-stone-900 font-serif-bn">
                {editingRoutine ? 'ক্লাস রুটিন সম্পাদনা করুন' : 'নতুন ক্লাস সময়সূচি যুক্ত করুন'}
              </h3>
              <button
                type="button"
                onClick={() => closeRoutineModal()}
                aria-label="বন্ধ করুন" title="বন্ধ করুন"
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">সপ্তাহের দিন:</label>
                  <select
                    required
                    value={formData.day_of_week}
                    onChange={(e) => setFormData({ ...formData, day_of_week: e.target.value as DayOfWeek })}
                    className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">দিন নির্বাচন করুন</option>
                    {DAYS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>



                <div>
                  <label className="block font-medium text-stone-700 mb-1">শুরুর সময়:</label>
                  <input
                    type="text"
                    required
                    value={formData.start_time}
                    onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                    placeholder="১০:০০"
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">শেষের সময়:</label>
                  <input
                    type="text"
                    required
                    value={formData.end_time}
                    onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                    placeholder="১১:০০"
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-3">
                  <CourseOfferingSelect
                    sessions={sessions}
                    offerings={offerings}
                    value={formData.course_offering_id}
                    selectedSessionId={selectedOfferingSession}
                    selectedYear={selectedOfferingYear}
                    onSessionChange={(value) => { setSelectedOfferingSession(value); setSelectedOfferingYear(''); handleCourseChange(''); }}
                    onYearChange={(value) => { setSelectedOfferingYear(value); handleCourseChange(''); }}
                    onOfferingChange={handleCourseChange}
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">কোর্স কোড:</label>
                  <input type="text" value={formData.course_code} readOnly className="w-full px-3 py-1.5 border border-stone-300 rounded-lg bg-stone-50" />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">কোর্সের নাম:</label>
                  <input type="text" required value={formData.course_title} readOnly className="w-full px-3 py-1.5 border border-stone-300 rounded-lg bg-stone-50" />
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">শিক্ষক নির্বাচন:</label>
                  {teachers.length > 0 ? (
                    <select required value={formData.teacher_id || ''} onChange={(e) => {
                      const teacher = teachers.find((item) => item.id === e.target.value);
                      setFormData({ ...formData, teacher_id: e.target.value, teacher_name: teacher?.full_name || '' });
                    }} className="w-full px-3 py-1.5 border border-stone-300 rounded-lg bg-white">
                      <option value="">শিক্ষক নির্বাচন করুন</option>
                      {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name} — {teacher.designation}</option>)}
                    </select>
                  ) : (
                    <input type="text" required value={formData.teacher_name} onChange={(e) => setFormData({ ...formData, teacher_name: e.target.value, teacher_id: '' })} placeholder="প্রথমে শিক্ষক তালিকা যোগ করুন" className="w-full px-3 py-1.5 border border-stone-300 rounded-lg" />
                  )}
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">কক্ষ নম্বর / স্থান:</label>
                  <input
                    type="text"
                    required
                    value={formData.room_number}
                    onChange={(e) => setFormData({ ...formData, room_number: e.target.value })}
                    placeholder="কক্ষ ২০৪ (কলা ভবন)"
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>


              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => closeRoutineModal()}
                  className="px-3 py-1.5 border border-stone-300 rounded-md bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

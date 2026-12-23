import React, { useEffect, useState } from 'react';
import { useBackDismiss } from '../../hooks/useBackDismiss';
import { loadAcademicWorkspace, saveStudyMaterial, deleteStudyMaterial } from '../../lib/academic/repository';
import { StudyMaterial, UserProfile } from '../../types';
import { AcademicSessionSelect } from '../shared/AcademicSessionSelect';
import { CourseOfferingSelect } from '../shared/CourseOfferingSelect';
import { AcademicSessionOption, CourseOffering } from '../../lib/academic/offerings';
import { 
  formatBengaliDate, 
  toBengaliNumber 
} from '../../lib/utils/bengali';
import { 
  BookOpen, 
  Plus, 
  Search, 
  Download, 
  FileText, 
  Trash2, 
  Edit3, 
  X, 
  Save, 
  Eye, 
  CheckCircle2 
} from 'lucide-react';

interface StudyMaterialsViewProps {
  currentUser: UserProfile | null;
}

export const StudyMaterialsView: React.FC<StudyMaterialsViewProps> = ({ currentUser }) => {
  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [sessions, setSessions] = useState<AcademicSessionOption[]>([]);
  const [selectedOfferingSession, setSelectedOfferingSession] = useState('');
  const [selectedOfferingYear, setSelectedOfferingYear] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshWorkspace = async () => {
    try {
      const data = await loadAcademicWorkspace();
      setMaterials(data.materials);
      setOfferings(data.offerings);
      setSessions(data.sessions);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'স্টাডি ম্যাটেরিয়াল লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshWorkspace(); }, []);

  const [search, setSearch] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('সকল সেশন');

  // Admin Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeMaterialModal = useBackDismiss(isModalOpen, () => setIsModalOpen(false));
  const [editingMaterial, setEditingMaterial] = useState<StudyMaterial | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    course_code: '',
    course_title: '',
    course_offering_id: '',
    semester: '',
    file_name: '',
    file_url: '',
    file_size: '',
  });


  const filteredMaterials = materials.filter((m) => {
    if (selectedSemester !== 'সকল সেশন' && (m.academic_session || m.semester) !== selectedSemester) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchTitle = m.title.toLowerCase().includes(q);
      const matchDesc = m.description.toLowerCase().includes(q);
      const matchCourse = m.course_title.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchCourse) return false;
    }
    return true;
  });

  const handleOpenAdd = () => {
    setEditingMaterial(null);
    setSelectedOfferingSession('');
    setSelectedOfferingYear('');
    setFormData({
      title: '',
      description: '',
      course_code: '',
      course_title: '',
      course_offering_id: '',
      semester: '',
      file_name: '',
      file_url: '',
      file_size: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (material: StudyMaterial) => {
    setEditingMaterial(material);
    const existingOffering = offerings.find((item) => item.id === material.course_offering_id);
    setSelectedOfferingSession(existingOffering?.academic_session_id || '');
    setSelectedOfferingYear(existingOffering ? String(existingOffering.year) : '');
    setFormData({
      title: material.title,
      description: material.description,
      course_code: material.course_code,
      course_title: material.course_title,
      course_offering_id: material.course_offering_id || '',
      semester: material.semester,
      file_name: material.file_name,
      file_url: material.file_url,
      file_size: material.file_size || '১.৫ মেগাবাইট',
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('আপনি কি এই স্টাডি ম্যাটেরিয়ালটি মুছে ফেলতে চান?')) return;
    try {
      await deleteStudyMaterial(id);
      setMaterials((items) => items.filter((item) => item.id !== id));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'ম্যাটেরিয়াল মুছতে ব্যর্থ হয়েছে।');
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
    if (!formData.title.trim() || !formData.course_code.trim() || !formData.course_title.trim() || !formData.course_offering_id || !formData.semester.trim() || !formData.file_name.trim() || !formData.file_url.trim()) {
      setLoadError('শিরোনাম, কোর্স অফারিং এবং ফাইলের তথ্য পূরণ করুন।');
      return;
    }
    const selectedOffering = offerings.find((item) => item.id === formData.course_offering_id);
    if (!selectedOffering || ((!selectedOffering.is_active || !selectedOffering.session_is_active || !selectedOffering.course_is_active) && selectedOffering.id !== editingMaterial?.course_offering_id)) {
      setLoadError('সক্রিয় সেশন ও বর্ষের একটি কোর্স অফারিং নির্বাচন করুন।');
      return;
    }
    try {
      await saveStudyMaterial({
        ...formData,
        semester: selectedOffering.session.session_name,
        course_offering_id: formData.course_offering_id,
        description: formData.description.trim(),
        file_type: 'application/pdf',
        is_published: true,
      }, editingMaterial?.id);
      await refreshWorkspace();
      closeMaterialModal();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'ম্যাটেরিয়াল সংরক্ষণ করা যায়নি।');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-emerald-800" />
            <span>স্টাডি ম্যাটেরিয়াল ও লেকচার আর্কাইভ</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগ · অনুমোদিত পাঠ্যসহায়ক নোট, সিলেবাস ও রেফারেন্স সংকলন
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex min-h-11 self-stretch sm:self-auto items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-gradient-to-r from-emerald-800 to-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-900/10 transition-all hover:-translate-y-0.5 hover:from-emerald-900 hover:to-emerald-800 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-emerald-600 dark:from-emerald-700 dark:to-emerald-800 dark:focus-visible:ring-offset-stone-950"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ম্যাটেরিয়াল আপলোড করুন</span>
          </button>
        )}
      </div>

      {loadError && <div role="alert" className="p-3 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{loadError}</div>}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নোট বা কোর্সের নাম দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <div className="flex items-center gap-2 text-xs self-start sm:self-auto">
          <span className="text-stone-500 font-medium">সেশন:</span>
          <AcademicSessionSelect value={selectedSemester === 'সকল সেশন' ? '' : selectedSemester} onChange={(value) => setSelectedSemester(value || 'সকল সেশন')} includeAll className="px-3 py-1.5 border border-stone-300 rounded-lg bg-white" />
        </div>
      </div>

      {/* Materials Grid */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-500 text-xs">স্টাডি ম্যাটেরিয়াল লোড হচ্ছে...</div>
      ) : filteredMaterials.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500"><BookOpen className="h-9 w-9 text-stone-400"/><p>এখনো কোনো স্টাডি ম্যাটেরিয়াল পাওয়া যায়নি।</p>{isAdmin && <button type="button" onClick={handleOpenAdd} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"><Plus className="mr-1 inline h-4 w-4"/>নতুন ম্যাটেরিয়াল তৈরি করুন</button>}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMaterials.map((item) => (
            <div
              key={item.id}
              className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded font-medium border border-emerald-200">
                    {item.course_title}
                  </span>
                  <span className="text-stone-400 font-mono text-[11px]">
                    {item.course_code}
                  </span>
                </div>

                <h3 className="text-base font-bold text-stone-900 leading-snug">
                  {item.title}
                </h3>

                <p className="text-xs text-stone-600 line-clamp-3 leading-relaxed">
                  {item.description}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-stone-100 text-xs">
                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span>আপলোড: {formatBengaliDate(item.created_at)}</span>
                  <span>ফাইলের আকার: {item.file_size}</span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => window.open(item.file_url, '_blank', 'noopener,noreferrer')}
                    className="py-1.5 px-3 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>পিডিএফ সংগ্রহ করুন</span>
                  </button>

                  {isAdmin && (
                    <div className="flex w-full items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                        title="সম্পাদনা"
                      >
                        <Edit3 className="w-3.5 h-3.5" /><span>সম্পাদনা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" /><span>মুছুন</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Upload / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-4 sm:p-6 border border-stone-200 my-2 sm:my-8 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-stone-900 font-serif-bn">
                {editingMaterial ? 'স্টাডি ম্যাটেরিয়াল সম্পাদনা' : 'নতুন পাঠ্যসহায়ক নোট যুক্ত করুন'}
              </h3>
              <button
                type="button"
                onClick={() => closeMaterialModal()}
                aria-label="বন্ধ করুন" title="বন্ধ করুন"
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  নোটের শিরোনাম <span className="text-rose-600">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="যেমন: প্লেটোর ভাববাদ ও রিপাবলিক দর্শন"
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  বিস্তারিত বর্ণনা:
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="নোটের সংক্ষিপ্ত পরিচিতি ও গুরুত্বপূর্ণ অধ্যায়ের উল্লেখ..."
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="col-span-2">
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
                  <input type="text" required value={formData.course_title} readOnly placeholder="কোর্স নির্বাচন করলে নাম দেখাবে" className="w-full px-3 py-1.5 border border-stone-300 rounded-lg bg-stone-50" />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">নির্বাচিত সেশন:</label>
                  <p className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-stone-50">{formData.semester || 'সেশন নির্বাচন করলে এখানে দেখাবে'}</p>
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">ফাইলের নাম (PDF):</label>
                  <input
                    type="text"
                    required
                    value={formData.file_name}
                    onChange={(e) => setFormData({ ...formData, file_name: e.target.value })}
                    placeholder="lecture_notes_ethics.pdf"
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">ফাইলের আকার:</label>
                  <input
                    type="text"
                    value={formData.file_size}
                    onChange={(e) => setFormData({ ...formData, file_size: e.target.value })}
                    placeholder="২.৫ মেগাবাইট"
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">ফাইলের URL <span className="text-rose-600">*</span>:</label>
                  <input
                    type="url"
                    required
                    value={formData.file_url}
                    onChange={(e) => setFormData({ ...formData, file_url: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => closeMaterialModal()}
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

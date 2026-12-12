import React, { useEffect, useState } from 'react';
import { useBackDismiss } from '../../hooks/useBackDismiss';
import { supabase } from '../../lib/supabase/client';
import { Notice, UserProfile } from '../../types';
import { 
  formatBengaliDate, 
  toBengaliNumber 
} from '../../lib/utils/bengali';
import { 
  Bell, 
  Plus, 
  Search, 
  FileText, 
  ArrowRight, 
  Edit3, 
  Trash2, 
  X, 
  Save, 
  Paperclip,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface NoticeListProps {
  currentUser: UserProfile | null;
  onSelectNotice: (id: string) => void;
}

export const NoticeList: React.FC<NoticeListProps> = ({ currentUser, onSelectNotice }) => {
  const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const loadNotices = async () => {
      if (!supabase) {
        setLoadError('ডেটাবেজ সংযোগ প্রস্তুত নয়।');
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      const { data, error } = await supabase
        .from('notices')
        .select('*')
        .order('created_at', { ascending: false });
      if (!active) return;
      if (error) setLoadError('নোটিশ লোড করা যায়নি: ' + error.message);
      else setNotices((data || []) as Notice[]);
      setIsLoading(false);
    };
    void loadNotices();
    return () => { active = false; };
  }, [currentUser?.id]);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'important'>('all');

  // Admin Create/Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeNoticeModal = useBackDismiss(isModalOpen, () => setIsModalOpen(false));
  const [editingNotice, setEditingNotice] = useState<Notice | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isImportant, setIsImportant] = useState(false);
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [attachmentName, setAttachmentName] = useState('');

  const filteredNotices = notices.filter((n) => {
    if (filterType === 'important' && !n.is_important) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchBody = n.body.toLowerCase().includes(q);
      if (!matchTitle && !matchBody) return false;
    }
    return true;
  });

  const handleOpenCreate = () => {
    setEditingNotice(null);
    setTitle('');
    setBody('');
    setIsImportant(false);
    setPublicationStatus('published');
    setAttachmentName('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (notice: Notice, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingNotice(notice);
    setTitle(notice.title);
    setBody(notice.body);
    setIsImportant(notice.is_important);
    setPublicationStatus(notice.publication_status);
    setAttachmentName(notice.attachment_name || '');
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!supabase || !confirm('আপনি কি নিশ্চিত যে এই নোটিশটি মুছে ফেলতে চান?')) return;
    const { data, error } = await supabase
      .from('notices')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) {
      setLoadError('নোটিশ মুছে ফেলা যায়নি: ' + error.message);
      return;
    }
    if (!data) {
      setLoadError('নোটিশটি ডেটাবেজে মুছতে পারেনি। আপনার প্রশাসনিক অনুমতি যাচাই করুন; তালিকাটি অপরিবর্তিত রাখা হয়েছে।');
      return;
    }
    setLoadError('');
    setNotices((current) => current.filter((notice) => notice.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !currentUser || !title.trim() || !body.trim()) return;

    setIsSaving(true);
    setLoadError('');
    const payload = {
      title: title.trim(),
      body: body.trim(),
      is_important: isImportant,
      publication_status: publicationStatus,
      attachment_name: attachmentName.trim() || null,
      attachment_url: null,
      updated_at: new Date().toISOString(),
    };
    const result = editingNotice
      ? await supabase.from('notices').update(payload).eq('id', editingNotice.id).select('*').single()
      : await supabase.from('notices').insert({
          ...payload,
          author_id: currentUser.id,
          author_name: currentUser.full_name,
        }).select('*').single();

    setIsSaving(false);
    if (result.error || !result.data) {
      setLoadError('নোটিশ সংরক্ষণ করা যায়নি: ' + (result.error?.message || 'অজানা সমস্যা'));
      return;
    }
    const saved = result.data as Notice;
    setNotices((current) => editingNotice
      ? current.map((notice) => notice.id === saved.id ? saved : notice)
      : [saved, ...current]);
    closeNoticeModal();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <Bell className="w-6 h-6 text-emerald-800" />
            <span>বিভাগীয় নোটিশ বোর্ড</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            মৌলভীবাজার সরকারি কলেজ · দর্শন বিভাগের পরীক্ষার সূচি, ক্লাস বিজ্ঞপ্তি ও জরুরি ঘোষণা
          </p>
        </div>

        {isAdmin && (
          <div className="w-full sm:w-auto flex justify-start sm:justify-end">
            <button type="button" onClick={handleOpenCreate}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-gradient-to-r from-emerald-800 to-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-900/10 transition-all hover:-translate-y-0.5 hover:from-emerald-900 hover:to-emerald-800 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:border-emerald-600 dark:from-emerald-700 dark:to-emerald-800 dark:focus-visible:ring-offset-stone-950">
              <Plus className="h-4 w-4" /><span>নতুন নোটিশ তৈরি করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নোটিশ অনুসন্ধান করুন..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <div className="flex items-center gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filterType === 'all'
                ? 'bg-stone-800 text-white'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            সকল নোটিশ ({toBengaliNumber(notices.length)})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('important')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filterType === 'important'
                ? 'bg-rose-700 text-white'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            জরুরি নির্দেশনা
          </button>
        </div>
      </div>

      {/* Notice List Cards */}
      {loadError && (
        <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">{loadError}</div>
      )}
      {isLoading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-500 text-xs">নোটিশ লোড হচ্ছে...</div>
      ) : filteredNotices.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500"><Bell className="h-9 w-9 text-stone-400"/><p>এখনো কোনো নোটিশ পাওয়া যায়নি।</p>{isAdmin && <button type="button" onClick={handleOpenCreate} className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"><Plus className="mr-1 inline h-4 w-4"/>নতুন নোটিশ তৈরি করুন</button>}</div>
      ) : (
        <div className="space-y-3.5">
          {filteredNotices.map((notice) => (
            <div
              key={notice.id}
              onClick={() => onSelectNotice(notice.id)}
              className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm hover:-translate-y-0.5 hover:border-emerald-600 hover:shadow-md transition-all cursor-pointer group space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                <div className="flex items-center gap-2">
                  {notice.is_important && (
                    <>
                      <span className="font-bold text-rose-700">জরুরি নোটিশ</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  {isAdmin && notice.publication_status === 'draft' && (
                    <>
                      <span className="text-amber-700 font-semibold">[খসড়া]</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{formatBengaliDate(notice.created_at)}</span>
                  <span aria-hidden="true">·</span>
                  <span>প্রকাশক: {notice.author_name}</span>
                </div>

                {isAdmin && (
                  <div className="flex w-full items-center justify-center gap-2 py-1">
                    <button
                      type="button"
                      onClick={(e) => handleOpenEdit(notice, e)}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                      title="নোটিশ সম্পাদনা"
                    >
                      <Edit3 className="w-3.5 h-3.5" /><span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(notice.id, e)}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      title="নোটিশ মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" /><span>Delete</span>
                    </button>
                  </div>
                )}
              </div>

              <h2 className="text-base sm:text-lg font-bold text-stone-900 group-hover:text-emerald-900 leading-snug">
                {notice.title}
              </h2>

              <p className="text-xs text-stone-600 line-clamp-3 leading-relaxed">
                {notice.body}
              </p>

              <div className="pt-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-800 flex items-center gap-1 group-hover:underline">
                  সম্পূর্ণ নোটিশ পড়ুন ও মতামত দিন
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>

                {notice.attachment_name && (
                  <span className="text-stone-500 text-[11px] flex items-center gap-1 bg-stone-100 px-2 py-0.5 rounded">
                    <Paperclip className="w-3 h-3 text-stone-400" />
                    <span>{notice.attachment_name}</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Notice Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full p-4 sm:p-6 border border-stone-200 my-2 sm:my-8 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-stone-900 font-serif-bn">
                {editingNotice ? 'নোটিশ সম্পাদনা করুন' : 'নতুন নোটিশ প্রকাশ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => closeNoticeModal()}
                aria-label="বন্ধ করুন" title="বন্ধ করুন"
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  নোটিশের শিরোনাম <span className="text-rose-600">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: ৩য় বর্ষের ইনকোর্স পরীক্ষার সময়সূচি প্রকাশ"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  নোটিশের বিস্তারিত বিবরণ <span className="text-rose-600">*</span>:
                </label>
                <textarea
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="নোটিশের সম্পূর্ণ বিবরণ এখানে লিখুন..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  সংযুক্তি ফাইলের নাম (ঐচ্ছিক PDF ফাইল):
                </label>
                <input
                  type="text"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="যেমন: exam_schedule_philosophy_2026.pdf"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isImportant}
                    onChange={(e) => setIsImportant(e.target.checked)}
                    className="text-emerald-800 rounded"
                  />
                  <span className="font-semibold text-stone-800">জরুরি বিজ্ঞপ্তি হিসেবে চিহ্নিত করুন</span>
                </label>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">প্রকাশের স্থিতি:</label>
                  <select
                    value={publicationStatus}
                    onChange={(e) => setPublicationStatus(e.target.value as any)}
                    className="w-full px-2 py-1.5 border border-stone-300 rounded-md bg-white"
                  >
                    <option value="published">সরাসরি প্রকাশিত (Published)</option>
                    <option value="draft">খসড়া (Draft)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => closeNoticeModal()}
                  className="px-3.5 py-1.5 border border-stone-300 rounded-md bg-white hover:bg-stone-100 text-stone-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-md flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও প্রকাশ'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

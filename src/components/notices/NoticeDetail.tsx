import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { UserProfile } from '../../types';
import { 
  formatBengaliDate, 
  formatBengaliDateTime, 
  toBengaliNumber 
} from '../../lib/utils/bengali';
import { 
  ArrowLeft, 
  Calendar, 
  User, 
  Paperclip, 
  Download, 
  MessageSquare, 
  Trash2, 
  Send, 
  ShieldCheck, 
  AlertCircle 
} from 'lucide-react';

interface NoticeDetailProps {
  noticeId: string;
  currentUser: UserProfile | null;
  onBack: () => void;
  onOpenLogin: () => void;
}

export const NoticeDetail: React.FC<NoticeDetailProps> = ({
  noticeId,
  currentUser,
  onBack,
  onOpenLogin,
}) => {
  const [notice, setNotice] = useState<import('../../types').Notice | null>(null);
  const [comments, setComments] = useState<import('../../types').NoticeComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) {
        setErrorMsg('ডেটাবেজ সংযোগ প্রস্তুত নয়।');
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      const [noticeResult, commentsResult] = await Promise.all([
        supabase.from('notices').select('*').eq('id', noticeId).maybeSingle(),
        supabase.from('notice_comments').select('*').eq('notice_id', noticeId).order('created_at', { ascending: true }),
      ]);
      if (!active) return;
      if (noticeResult.error) setErrorMsg('নোটিশ লোড করা যায়নি: ' + noticeResult.error.message);
      else setNotice((noticeResult.data || null) as import('../../types').Notice | null);
      if (commentsResult.error) setErrorMsg((previous) => previous || ('মন্তব্য লোড করা যায়নি: ' + commentsResult.error.message));
      else setComments((commentsResult.data || []) as import('../../types').NoticeComment[]);
      setIsLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [noticeId]);

  if (isLoading) {
    return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-stone-500 text-sm">নোটিশ লোড হচ্ছে...</div>;
  }

  if (!notice) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-stone-500 text-sm">নোটিশটি খুঁজে পাওয়া যায়নি বা প্রত্যাহার করা হয়েছে।</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 py-2 px-4 bg-stone-800 text-white text-xs rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>নোটিশ বোর্ডে ফিরুন</span>
        </button>
      </div>
    );
  }

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentUser) {
      onOpenLogin();
      return;
    }

    if (!newComment.trim()) {
      setErrorMsg('মন্তব্যের বিষয়বস্তু খালি রাখা যাবে না।');
      return;
    }

    if (!supabase || !currentUser) return;
    setIsSubmitting(true);
    const { data, error } = await supabase.from('notice_comments').insert({
      notice_id: noticeId,
      author_id: currentUser.id,
      author_name: currentUser.full_name,
      author_role: currentUser.role === 'department_admin' || currentUser.role === 'super_admin' || currentUser.role === 'admin' ? 'admin' : currentUser.role,
      comment_body: newComment.trim(),
    }).select('*').single();
    setIsSubmitting(false);
    if (error || !data) {
      setErrorMsg('মন্তব্য যোগ করা যায়নি: ' + (error?.message || 'অজানা সমস্যা'));
    } else {
      setComments((current) => [...current, data as import('../../types').NoticeComment]);
      setNewComment('');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!supabase || !confirm('আপনি কি এই মন্তব্যটি মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('notice_comments').delete().eq('id', commentId);
    if (error) setErrorMsg('মন্তব্য মুছে ফেলা যায়নি: ' + error.message);
    else setComments((current) => current.filter((comment) => comment.id !== commentId));
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 py-1.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>সকল নোটিশে ফিরে যান</span>
        </button>
      </div>

      {/* Main Notice Article */}
      <article className="bg-white rounded-2xl border border-stone-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="space-y-3 pb-6 border-b border-stone-200">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            {notice.is_important && (
              <>
                <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                  জরুরি বিজ্ঞপ্তি
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              <span>{formatBengaliDate(notice.created_at)}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-stone-400" />
              <span>প্রকাশক: {notice.author_name}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>মৌলভীবাজার সরকারি কলেজ</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold font-serif-bn text-stone-900 leading-snug">
            {notice.title}
          </h1>
        </div>

        {/* Notice Body */}
        <div className="text-stone-800 text-sm sm:text-base leading-relaxed whitespace-pre-line space-y-4 font-normal">
          {notice.body}
        </div>

        {/* Attachment Card */}
        {notice.attachment_name && (
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                <Paperclip className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-stone-900">
                  সংযুক্ত ফাইল: {notice.attachment_name}
                </div>
                <div className="text-[11px] text-stone-500">
                  অফিসিয়াল সার্কুলার কপি (PDF ডকুমেন্ট)
                </div>
              </div>
            </div>

            {notice.attachment_url ? (
              <a
                href={notice.attachment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="py-1.5 px-3 bg-emerald-800 hover:bg-emerald-900 text-white rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ডাউনলোড করুন</span>
              </a>
            ) : (
              <span className="text-[11px] text-stone-500 shrink-0">ফাইলটি এখনো আপলোড করা হয়নি</span>
            )}
          </div>
        )}
      </article>

      {/* Notice Comments Section */}
      <section className="bg-white rounded-2xl border border-stone-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <h2 className="text-lg font-bold font-serif-bn text-stone-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-emerald-800" />
            <span>মন্তব্য ও প্রশ্নোত্তর ({toBengaliNumber(comments.length)})</span>
          </h2>
          <span className="text-xs text-stone-400">অ্যাকাডেমিক শিষ্টাচার মেনে চলুন</span>
        </div>

        {/* Comments Stream */}
        <div className="space-y-4">
          {comments.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-6">
              এখনো কোনো মন্তব্য করা হয়নি। আপনার কোনো জিজ্ঞাসা থাকলে নিচে লিখুন।
            </p>
          ) : (
            comments.map((comm) => {
              const isOwn = currentUser?.id === comm.author_id;
              const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(currentUser?.role || '');
              const canDelete = isOwn || isAdmin;

              return (
                <div
                  key={comm.id}
                  className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900">{comm.author_name}</span>
                      {['admin', 'department_admin', 'super_admin'].includes(comm.author_role) ? (
                        <span className="inline-flex items-center gap-0.5 text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded text-[11px] font-semibold border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" /> বিভাগীয় প্রধান
                        </span>
                      ) : (
                        <span className="text-stone-500 text-[11px]">{comm.author_role === 'teacher' ? 'শিক্ষক' : 'শিক্ষার্থী'}</span>
                      )}
                      <span aria-hidden="true" className="text-stone-300">·</span>
                      <span className="text-stone-400 text-[11px]">
                        {formatBengaliDateTime(comm.created_at)}
                      </span>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comm.id)}
                        className="p-1 text-stone-400 hover:text-rose-600 transition-colors rounded"
                        title={isAdmin && !isOwn ? 'মডারেশন: মন্তব্য মুছে ফেলুন' : 'নিজের মন্তব্য মুছুন'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-stone-700 leading-relaxed text-xs">
                    {comm.comment_body}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Comment Input Form */}
        {currentUser ? (
          <form onSubmit={handleAddComment} className="pt-4 border-t border-stone-200 space-y-3">
            {errorMsg && (
              <div className="p-2.5 bg-rose-50 text-rose-800 text-xs rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                আপনার প্রাসঙ্গিক মন্তব্য বা প্রশ্ন লিখুন:
              </label>
              <textarea
                rows={3}
                required
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="এই নোটিশ সংক্রান্ত আপনার বক্তব্য লিখুন..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl focus:ring-2 focus:ring-emerald-700 focus:outline-hidden bg-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="py-2 px-5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'প্রকাশ হচ্ছে...' : 'মন্তব্য প্রকাশ করুন'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 text-center space-y-2">
            <p className="text-xs text-stone-600">
              মন্তব্য প্রকাশ করতে এবং অ্যাকাডেমিক আলোচনায় যুক্ত হতে দয়া করে লগইন করুন।
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="py-1.5 px-4 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              লগইন করুন
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

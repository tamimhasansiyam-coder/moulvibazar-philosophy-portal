import React from 'react';
import { Mail, Phone, MapPin, Building, GraduationCap, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-stone-900 text-stone-300 mt-16 border-t border-stone-800 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Institutional Identity */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-white font-bold text-lg font-serif-bn">
              <GraduationCap className="w-6 h-6 text-emerald-400" />
              <span>দর্শন বিভাগ</span>
            </div>
            <p className="text-stone-400 text-xs sm:text-sm leading-relaxed">
              মৌলভীবাজার সরকারি কলেজ, কুসুমবাগ, মৌলভীবাজার - ৩২০০, সিলেট বিভাগ, বাংলাদেশ। জাতীয় বিশ্ববিদ্যালয়ের অধিভুক্ত ঐতিহ্যবাহী সর্বোচ্চ বিদ্যাপীঠ।
            </p>
            <div className="pt-2 text-xs text-stone-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>ডিজিটাল অ্যাকাডেমিক উপস্থিতি ও ব্যবস্থাপনা পোর্টাল</span>
            </div>
          </div>

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="text-stone-100 font-semibold font-serif-bn text-base">যোগাযোগ ও তথ্য</h4>
            <ul className="space-y-2 text-xs sm:text-sm text-stone-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>দর্শন ভবন (কক্ষ ২০৪), মৌলভীবাজার সরকারি কলেজ</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>+৮৮০ ১৭১২৩ ৪৫৬৭৮ (অফিস)</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>philosophy.mgc@gmail.com</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Building className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>কলেজ কোড: ৩২০১ · জাতীয় বিশ্ববিদ্যালয়</span>
              </li>
            </ul>
          </div>

          {/* Academic Policy & Hours */}
          <div className="space-y-3">
            <h4 className="text-stone-100 font-semibold font-serif-bn text-base">অ্যাকাডেমিক নীতিমালা</h4>
            <p className="text-xs text-stone-400 leading-relaxed">
              জাতীয় বিশ্ববিদ্যালয়ের নিয়ম অনুযায়ী পরীক্ষায় অংশগ্রহণের জন্য ন্যূনতম ৭৫% ক্লাসে উপস্থিতি বাধ্যতামূলক। কোনো কারণে উপস্থিতি ৬০% এর নিচে নামলে নন-কলেজিয়েট বা ডিস-কলেজিয়েট হিসেবে গণ্য হবে।
            </p>
            <div className="pt-2 text-xs text-emerald-400 bg-stone-800/80 p-2.5 rounded-lg border border-stone-700/60">
              অফিস সময়: রবিবার থেকে বৃহস্পতিবার, সকাল ৯:০০ টা হতে বিকাল ৪:০০ টা পর্যন্ত।
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-stone-800 flex flex-col sm:flex-row items-center justify-between text-xs text-stone-400 gap-3">
          <div>
            © {new Date().getFullYear()} দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ। সর্বস্বত্ব সংরক্ষিত।
          </div>
          <div className="flex items-center gap-4 text-stone-400">
            <span>গোপনীয়তা নীতি</span>
            <span aria-hidden="true">·</span>
            <span>ব্যবহারবিধি</span>
            <span aria-hidden="true">·</span>
            <span>সহায়তা ডেস্ক</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

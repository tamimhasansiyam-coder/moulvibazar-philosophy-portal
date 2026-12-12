import React, { useState } from 'react';
import { BookOpen, Bell, CalendarDays, MessageSquare, Users, GraduationCap, ArrowLeft, CheckCircle2 } from 'lucide-react';

type PreviewRole = 'student' | 'teacher';
interface Props { role: PreviewRole; activeView: string; onNavigate: (view: string) => void; onDashboard: () => void; }
const studentItems = [['routine','ক্লাস রুটিন'],['materials','স্টাডি ম্যাটেরিয়াল'],['notices','নোটিশ বোর্ড'],['chat','শিক্ষক যোগাযোগ']] as const;
const teacherItems = [['notices','বিভাগীয় নোটিশ'],['course-management','কোর্স ব্যবস্থাপনা'],['routine','ক্লাস রুটিন'],['materials','স্টাডি ম্যাটেরিয়াল'],['admin-students','শিক্ষার্থী ব্যবস্থাপনা'],['chat','শিক্ষক যোগাযোগ']] as const;
const labels: Record<string,string> = {routine:'ক্লাস রুটিন',materials:'স্টাডি ম্যাটেরিয়াল',notices:'নোটিশ বোর্ড',chat:'শিক্ষক যোগাযোগ','course-management':'কোর্স ব্যবস্থাপনা','admin-students':'শিক্ষার্থী ব্যবস্থাপনা'};
const samples: Record<string,string[]> = {
 routine:['রবিবার · ১০:০০–১১:০০ · পাশ্চাত্য দর্শন','সোমবার · ১১:০০–১২:০০ · ভারতীয় দর্শন','বুধবার · ১২:০০–১:০০ · যুক্তিবিদ্যা'],
 materials:['পাশ্চাত্য দর্শন — Renaissance ও Reformation (পিডিএফ নমুনা)','যুক্তিবিদ্যা — প্রাথমিক পাঠ (নোট)','ভারতীয় দর্শন — সাংখ্য দর্শন (রিডিং লিস্ট)'],
 notices:['পরবর্তী ক্লাসের সময়সূচি সংক্রান্ত বিজ্ঞপ্তি','সেমিস্টার পরীক্ষার প্রস্তুতি নির্দেশনা','বিভাগীয় সেমিনার — নমুনা ঘোষণা'],
 chat:['বিভাগীয় আলোচনা — নমুনা বার্তা','শিক্ষক-শিক্ষার্থী যোগাযোগ — ডেমো থ্রেড'],
 'course-management':['পাশ্চাত্য দর্শনের ইতিহাস','ভারতীয় দর্শনের রূপরেখা','যুক্তিবিদ্যা ও বৈজ্ঞানিক পদ্ধতি'],
 'admin-students':['২০২৩-২৪ সেশন · ডেমো শিক্ষার্থী ০১','২০২২-২৩ সেশন · ডেমো শিক্ষার্থী ০২','২০২১-২২ সেশন · ডেমো শিক্ষার্থী ০৩']
};
export const RolePreviewWorkspace: React.FC<Props> = ({role,activeView,onNavigate,onDashboard}) => {
 const [selected,setSelected]=useState<number|null>(null);
 const [message,setMessage]=useState('');
 const items=role==='student'?studentItems:teacherItems;
 const Icon=activeView==='routine'?CalendarDays:activeView==='materials'||activeView==='course-management'?BookOpen:activeView==='chat'?MessageSquare:activeView==='admin-students'?Users:Bell;
 const rows=samples[activeView]||[];
 return <section className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
  <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4">
   <div className="flex items-center gap-2 text-amber-950 dark:text-amber-100 text-sm font-semibold"><CheckCircle2 className="w-4 h-4"/> নিরাপদ ভূমিকা প্রিভিউ · শুধু নমুনা তথ্য</div>
   <p className="text-xs text-amber-900 dark:text-amber-200 mt-1">এখানকার মেনু ও বাটনগুলো ডেমো। কোনো Supabase read/write, বাস্তব বার্তা, আপলোড বা অ্যাকাউন্ট পরিবর্তন হয় না।</p>
  </div>
  <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4">
   <nav className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-3 space-y-1" aria-label="প্রিভিউ নেভিগেশন">
    <button onClick={onDashboard} className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-left hover:bg-stone-100 dark:hover:bg-stone-800"><ArrowLeft className="w-4 h-4"/> ড্যাশবোর্ডে ফিরুন</button>
    {items.map(([id,label])=><button key={id} onClick={()=>{setSelected(null);setMessage('');onNavigate(id);}} className={'w-full text-left rounded-lg px-3 py-2 text-sm '+(activeView===id?'bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100 font-semibold':'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800')}>{label}</button>)}
   </nav>
   <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 space-y-4">
    <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 flex items-center justify-center"><Icon className="w-5 h-5"/></div><div><h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">{labels[activeView]||'ডেমো পৃষ্ঠা'}</h2><p className="text-xs text-stone-500 dark:text-stone-400">নমুনা বিষয়বস্তু · বাস্তব তথ্য নয়</p></div></div>
    {(activeView==='course-management'||activeView==='admin-students')&&<div className="flex flex-wrap gap-2"><button onClick={()=>setMessage('নতুন এন্ট্রি ফর্মটি ডেমো মোডে খোলা হয়েছে।')} className="rounded-lg bg-emerald-800 text-white px-3 py-2 text-xs font-semibold">+ নতুন যোগ করুন</button><button onClick={()=>setMessage('ফিল্টার প্রয়োগ হয়েছে (নমুনা)।')} className="rounded-lg border border-stone-300 dark:border-stone-600 px-3 py-2 text-xs">ফিল্টার</button></div>}
    <div className="space-y-2">{rows.map((row,index)=><button key={row} onClick={()=>setSelected(index)} className={'w-full text-left rounded-xl border p-3 text-sm '+(selected===index?'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 dark:border-emerald-700':'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800')}><span className="font-medium text-stone-800 dark:text-stone-100">{row}</span>{selected===index&&<p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">নির্বাচিত — বিস্তারিত নমুনা দেখানো হচ্ছে।</p>}</button>)}</div>
    {activeView==='chat'&&<div className="flex gap-2"><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="ডেমো বার্তা লিখুন" className="min-w-0 flex-1 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent px-3 py-2 text-sm"/><button onClick={()=>setMessage(message?'ডেমো: বার্তা পাঠানো হয়নি (নিরাপদ প্রিভিউ)।':'আগে একটি বার্তা লিখুন।')} className="rounded-lg bg-emerald-800 text-white px-3 py-2 text-xs">পাঠান</button></div>}
    {message&&<p role="status" className="rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 p-3 text-xs">{message}</p>}
    <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400"><GraduationCap className="w-4 h-4"/> {role==='student'?'শিক্ষার্থী':'শিক্ষক'} ভিউ · লোকাল ডেমো ইন্টারঅ্যাকশন</div>
   </div>
  </div>
 </section>;
};
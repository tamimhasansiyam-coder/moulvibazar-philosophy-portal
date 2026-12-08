import {
  UserProfile,
  Course,
  AttendanceSettings,
  AttendanceSession,
  AttendanceRecord,
  Notice,
  NoticeComment,
  StudyMaterial,
  ClassRoutine,
  ClassChatMessage,
  AuditLog,
  StudentAttendanceStats,
  AttendanceStatus,
  TeacherDirective,
  StudentInquiry,
  TeacherChatSession,
} from '../../types';

const STORAGE_KEY = 'mgc_philosophy_portal_db_v2';
const AUTH_KEY = 'mgc_philosophy_current_user';

// Initial realistic Bengali seed data
const INITIAL_COURSES: Course[] = [
  {
    id: 'c1',
    code: 'PHIL-101',
    title: 'দর্শনের ভূমিকা (Introduction to Philosophy)',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    credits: 4.0,
  },
  {
    id: 'c2',
    code: 'PHIL-102',
    title: 'যুক্তিবিদ্যা (Introduction to Logic)',
    semester: '১ম বর্ষ / ২য় সেমিস্টার',
    credits: 4.0,
  },
  {
    id: 'c3',
    code: 'PHIL-201',
    title: 'পাশ্চাত্য দর্শনের ইতিহাস: প্রাচীন ও মধ্যযুগ',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    credits: 4.0,
  },
  {
    id: 'c4',
    code: 'PHIL-202',
    title: 'সাধারণ নীতিবিদ্যা (General Ethics)',
    semester: '২য় বর্ষ / ৪র্থ সেমিস্টার',
    credits: 4.0,
  },
  {
    id: 'c5',
    code: 'PHIL-301',
    title: 'মুসলিম দর্শন ও আধুনিক চিন্তাধারা',
    semester: '৩য় বর্ষ / ৫ম সেমিস্টার',
    credits: 4.0,
  },
  {
    id: 'c6',
    code: 'PHIL-401',
    title: 'সমকালীন দর্শন ও জ্ঞানতত্ত্ব',
    semester: '৪র্থ বর্ষ / ৭ম সেমিস্টার',
    credits: 4.0,
  },
];

const INITIAL_SETTINGS: AttendanceSettings = {
  id: 'set1',
  late_credit_weight: 0.50, // দেরিতে উপস্থিতি = ৫০% ক্রেডিট
  min_attendance_threshold: 75,
  department_name: 'দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ',
  head_of_department: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
  contact_email: 'philosophy.mgc@gmail.com',
  contact_phone: '+8801712345678',
  updated_at: new Date().toISOString(),
};

const INITIAL_PROFILES: UserProfile[] = [
  {
    id: 'admin-1',
    full_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    role: 'admin',
    department: 'দর্শন বিভাগ',
    email: 'head.philosophy@mgc.ac.bd',
    phone: '+8801712345678',
    password: 'admin123',
    is_verified: true,
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'student-1',
    full_name: 'আব্দুল্লাহ আল নোমান',
    roll_number: '১০১',
    reg_number: '২০২২৩৪০১',
    session: '২০২২-২০২৩',
    batch: 'ব্যাচ-১২',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    department: 'দর্শন বিভাগ',
    email: 'noman.student@mgc.ac.bd',
    phone: '+8801711122233',
    guardian_phone: '+8801811122233',
    password: 'student123',
    is_verified: true,
    role: 'student',
    status: 'active',
    created_at: '2026-01-10T00:00:00.000Z',
    updated_at: '2026-01-10T00:00:00.000Z',
  },
  {
    id: 'student-2',
    full_name: 'ফাতিমা তুজ জোহরা',
    roll_number: '১০২',
    reg_number: '২০২২৩৪০২',
    session: '২০২২-২০২৩',
    batch: 'ব্যাচ-১২',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    department: 'দর্শন বিভাগ',
    email: 'fatima.student@mgc.ac.bd',
    phone: '+8801722233344',
    guardian_phone: '+8801822233344',
    password: 'student123',
    is_verified: true,
    role: 'student',
    status: 'active',
    created_at: '2026-01-11T00:00:00.000Z',
    updated_at: '2026-01-11T00:00:00.000Z',
  },
  {
    id: 'student-3',
    full_name: 'তানভীর আহমেদ সৌরভ',
    roll_number: '১০৩',
    reg_number: '২০২২৩৪০৩',
    session: '২০২২-২০২৩',
    batch: 'ব্যাচ-১২',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    department: 'দর্শন বিভাগ',
    email: 'tanvir.student@mgc.ac.bd',
    phone: '+8801733344455',
    guardian_phone: '+8801833344455',
    password: 'student123',
    is_verified: true,
    role: 'student',
    status: 'active',
    created_at: '2026-01-12T00:00:00.000Z',
    updated_at: '2026-01-12T00:00:00.000Z',
  },
  {
    id: 'student-4',
    full_name: 'সাদিয়া সুলতানা তিথি',
    roll_number: '১০৪',
    reg_number: '২০২৩৩৪১০',
    session: '২০২৩-২০২৪',
    batch: 'ব্যাচ-১৩',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    department: 'দর্শন বিভাগ',
    email: 'sadia.student@mgc.ac.bd',
    phone: '+8801744455566',
    guardian_phone: '+8801844455566',
    password: 'student123',
    is_verified: false,
    verification_code: '482910',
    role: 'student',
    status: 'active',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'student-5',
    full_name: 'মেহেদী হাসান শুভ',
    roll_number: '১০৫',
    reg_number: '২০২৩৩৪১১',
    session: '২০২৩-২০২৪',
    batch: 'ব্যাচ-১৩',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    department: 'দর্শন বিভাগ',
    email: 'mehedi.student@mgc.ac.bd',
    phone: '+8801755566677',
    guardian_phone: '+8801855566677',
    password: 'student123',
    is_verified: true,
    role: 'student',
    status: 'active',
    created_at: '2026-02-02T00:00:00.000Z',
    updated_at: '2026-02-02T00:00:00.000Z',
  },
];

const INITIAL_ROUTINES: ClassRoutine[] = [
  {
    id: 'r1',
    day_of_week: 'রবিবার',
    start_time: '১০:০০',
    end_time: '১১:০০',
    course_code: 'PHIL-101',
    course_title: 'দর্শনের ভূমিকা',
    teacher_name: 'প্রভাষক মোহাম্মদ আব্দুল হামিদ',
    room_number: 'কক্ষ ২০৪ (কলা ভবন)',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    is_published: true,
    author_id: 'admin-1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'r2',
    day_of_week: 'রবিবার',
    start_time: '১১:১৫',
    end_time: '১২:১৫',
    course_code: 'PHIL-201',
    course_title: 'পাশ্চাত্য দর্শনের ইতিহাস',
    teacher_name: 'সহকারী অধ্যাপক নাসরিন জাহান',
    room_number: 'কক্ষ ২০৫ (কলা ভবন)',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    is_published: true,
    author_id: 'admin-1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'r3',
    day_of_week: 'সোমবার',
    start_time: '১০:০০',
    end_time: '১১:০০',
    course_code: 'PHIL-202',
    course_title: 'সাধারণ নীতিবিদ্যা',
    teacher_name: 'সহযোগী অধ্যাপক ড. সৈয়দ মকসুদ আলী',
    room_number: 'কক্ষ ২০৫ (কলা ভবন)',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    is_published: true,
    author_id: 'admin-1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'r4',
    day_of_week: 'মঙ্গলবার',
    start_time: '১১:০০',
    end_time: '১২:০০',
    course_code: 'PHIL-102',
    course_title: 'যুক্তিবিদ্যা',
    teacher_name: 'প্রভাষক মোহাম্মদ আব্দুল হামিদ',
    room_number: 'কক্ষ ২০৪ (কলা ভবন)',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    is_published: true,
    author_id: 'admin-1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'r5',
    day_of_week: 'বুধবার',
    start_time: '১০:০০',
    end_time: '১১:০০',
    course_code: 'PHIL-301',
    course_title: 'মুসলিম দর্শন ও আধুনিক চিন্তাধারা',
    teacher_name: 'সহকারী অধ্যাপক নাসরিন জাহান',
    room_number: 'কক্ষ ২০৪ (কলা ভবন)',
    semester: '৩য় বর্ষ / ৫ম সেমিস্টার',
    is_published: true,
    author_id: 'admin-1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

const INITIAL_NOTICES: Notice[] = [
  {
    id: 'n1',
    title: '২০২৩-২০২৪ ও ২০২৪-২০২৫ শিক্ষাবর্ষের ক্লাস রুটিন ও উপস্থিতি সংক্রান্ত জরুরি নির্দেশনা',
    body: 'মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগের সকল বর্ষের শিক্ষার্থীদের জানানো যাচ্ছে যে, জাতীয় বিশ্ববিদ্যালয়ের নীতিমালা অনুযায়ী পরীক্ষায় অংশগ্রহণের জন্য ন্যূনতম ৭৫% ক্লাসে উপস্থিতি বাধ্যতামূলক। শিক্ষার্থীদের নিয়মিত ক্লাসে অংশগ্রহণ নিশ্চিত করার জন্য অনুরোধ করা হচ্ছে। বিভাগের নোটিশ বোর্ড ও এই অনলাইন পোর্টালে প্রতিদিনের উপস্থিতি যাচাই করা যাবে।',
    author_id: 'admin-1',
    author_name: 'বিভাগীয় প্রধান',
    is_important: true,
    publication_status: 'published',
    attachment_name: 'academic_circular_mgc_phil.pdf',
    attachment_url: '#',
    created_at: '2026-10-20T09:30:00.000Z',
    updated_at: '2026-10-20T09:30:00.000Z',
  },
  {
    id: 'n2',
    title: '২য় বর্ষ (৩য় সেমিস্টার) ইনকোর্স পরীক্ষা ও অ্যাসাইনমেন্ট আহ্বান',
    body: 'দর্শন বিভাগের ২য় বর্ষের সকল শিক্ষার্থীর জানানো যাচ্ছে যে, আগামী মাসের প্রথম সপ্তাহে "পাশ্চাত্য দর্শনের ইতিহাস" এবং "নীতিবিদ্যা" কোর্সের ইনকোর্স পরীক্ষা অনুষ্ঠিত হবে। নির্ধারিত কোর্স শিক্ষকের নিকট আগামী বৃহস্পতিবারের মধ্যে অ্যাসাইনমেন্ট জমা প্রদান করতে হবে।',
    author_id: 'admin-1',
    author_name: 'পরীক্ষা উপ-কমিটি',
    is_important: false,
    publication_status: 'published',
    created_at: '2026-10-22T14:15:00.000Z',
    updated_at: '2026-10-22T14:15:00.000Z',
  },
];

const INITIAL_COMMENTS: NoticeComment[] = [
  {
    id: 'comm-1',
    notice_id: 'n2',
    author_id: 'student-1',
    author_name: 'আব্দুল্লাহ আল নোমান',
    author_role: 'student',
    comment_body: 'স্যার, অ্যাসাইনমেন্টের নির্দিষ্ট কোনো পৃষ্ঠা সংখ্যা বা ফরম্যাট নির্ধারিত আছে কি?',
    created_at: '2026-10-22T15:30:00.000Z',
    updated_at: '2026-10-22T15:30:00.000Z',
  },
  {
    id: 'comm-2',
    notice_id: 'n2',
    author_id: 'admin-1',
    author_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    author_role: 'admin',
    comment_body: 'অ্যাসাইনমেন্ট ৫ থেকে ৭ পৃষ্ঠার মধ্যে এ৪ সাইজ কাগজে স্বহস্তে লিখে জমা দিতে হবে।',
    created_at: '2026-10-22T16:00:00.000Z',
    updated_at: '2026-10-22T16:00:00.000Z',
  },
];

const INITIAL_MATERIALS: StudyMaterial[] = [
  {
    id: 'mat-1',
    title: 'পাশ্চাত্য দর্শনের ইতিহাস: প্লেটোর ভাববাদ ও এরিস্টটলের কার্যকারণ তত্ত্ব',
    description: '২য় বর্ষের ৩য় সেমিস্টারের PHIL-201 কোর্সের সহায়ক লেকচার নোট ও গুরুত্বপূর্ণ প্রশ্নাবলি।',
    course_code: 'PHIL-201',
    course_title: 'পাশ্চাত্য দর্শনের ইতিহাস',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    file_url: 'https://example.com/lecture_plato_aristotle.pdf',
    file_name: 'lecture_plato_aristotle.pdf',
    file_size: '২.৪ মেগাবাইট',
    file_type: 'application/pdf',
    is_published: true,
    uploaded_by: 'admin-1',
    uploader_name: 'বিভাগীয় প্রধান',
    created_at: '2026-10-18T10:00:00.000Z',
    updated_at: '2026-10-18T10:00:00.000Z',
  },
  {
    id: 'mat-2',
    title: 'যুক্তিবিদ্যার মৌলিক নিয়মাবলি ও অনুমান পদ্ধতি',
    description: '১ম বর্ষের যুক্তিবিদ্যা কোর্সের সিলেবাসভিত্তিক সহায়ক হ্যান্ডআউট ও বিগত বছরের প্রশ্ন সমাধান।',
    course_code: 'PHIL-102',
    course_title: 'যুক্তিবিদ্যা',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    file_url: 'https://example.com/logic_fundamentals.pdf',
    file_name: 'logic_fundamentals.pdf',
    file_size: '১.৮ মেগাবাইট',
    file_type: 'application/pdf',
    is_published: true,
    uploaded_by: 'admin-1',
    uploader_name: 'সহকারী অধ্যাপক নাসরিন জাহান',
    created_at: '2026-10-19T11:00:00.000Z',
    updated_at: '2026-10-19T11:00:00.000Z',
  },
  {
    id: 'mat-3',
    title: 'নীতিবিদ্যার ব্যবহারিক রূপরেখা ও নৈতিক মানদণ্ড',
    description: 'উপযোগবাদ ও কান্টের নীতিদর্শন বিষয়ক বিশদ আলোচনা ও রেফারেন্স বইয়ের তালিকা।',
    course_code: 'PHIL-202',
    course_title: 'সাধারণ নীতিবিদ্যা',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    file_url: 'https://example.com/ethics_kant_utilitarianism.pdf',
    file_name: 'ethics_kant_utilitarianism.pdf',
    file_size: '৩.১ মেগাবাইট',
    file_type: 'application/pdf',
    is_published: true,
    uploaded_by: 'admin-1',
    uploader_name: 'বিভাগীয় প্রধান',
    created_at: '2026-10-21T12:00:00.000Z',
    updated_at: '2026-10-21T12:00:00.000Z',
  },
];

const INITIAL_CHAT_SESSIONS: TeacherChatSession[] = [
  {
    id: 'session-1',
    title: 'ফিল-২০১: যুক্তিবিদ্যা ও পাশ্চাত্য দর্শন অ্যাকাডেমিক প্রশ্নোত্তর সেশন',
    topic: '২য় বর্ষের যুক্তিবিদ্যা ও অধিবিদ্যা সম্পর্কিত আলোচনা এবং শিক্ষক কর্তৃক দিকনির্দেশনা',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    teacher_id: 'admin-1',
    teacher_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    is_active: true,
    opened_at: '2026-10-24T09:00:00.000Z',
  },
  {
    id: 'session-2',
    title: 'আসন্ন ইনকোর্স পরীক্ষার প্রস্তুতি ও সিলেবাস পর্যালোচনা সেশন',
    topic: '১ম বর্ষের শিক্ষার্থীদের পরীক্ষা পদ্ধতি ও প্রশ্ন কাঠামো সংক্রান্ত দিকনির্দেশনা',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    teacher_id: 'admin-1',
    teacher_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    is_active: false,
    opened_at: '2026-10-21T10:00:00.000Z',
    closed_at: '2026-10-21T12:00:00.000Z',
  },
];

const INITIAL_CHAT: ClassChatMessage[] = [
  {
    id: 'chat-1',
    session_id: 'session-1',
    author_id: 'admin-1',
    author_name: 'বিভাগীয় প্রধান',
    author_role: 'admin',
    body: 'দর্শন বিভাগের যুক্তিবিদ্যা কোর্সের প্রশ্নোত্তর সেশন চালু করা হলো। শিক্ষার্থীরা পাঠ্যবই সংক্রান্ত প্রাসঙ্গিক প্রশ্ন করতে পারো।',
    created_at: '2026-10-24T09:00:00.000Z',
  },
  {
    id: 'chat-2',
    session_id: 'session-1',
    author_id: 'student-1',
    author_name: 'আব্দুল্লাহ আল নোমান',
    author_role: 'student',
    body: 'স্যার, অ্যারিস্টটলের অনুমান তত্ত্ব এবং ভারতীয় ন্যায় অনুমানের প্রধান পার্থক্য কী?',
    created_at: '2026-10-24T09:15:00.000Z',
  },
  {
    id: 'chat-3',
    session_id: 'session-1',
    author_id: 'admin-1',
    author_name: 'বিভাগীয় প্রধান',
    author_role: 'admin',
    body: 'উত্তম প্রশ্ন নোমান। অ্যারিস্টটলীয় অবরোহ অবয়ব ত্রি-অবয়বী, পক্ষান্তরে ন্যায় দর্শন পঞ্চাবয়বী পদ্ধতির উপর প্রতিষ্ঠিত। পরবর্তী ক্লাসে এটি আরও বিশদ আলোচনা করা হবে।',
    created_at: '2026-10-24T09:20:00.000Z',
  },
];

const INITIAL_DIRECTIVES: TeacherDirective[] = [
  {
    id: 'dir-1',
    teacher_id: 'admin-1',
    teacher_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    teacher_role: 'বিভাগীয় প্রধান',
    title: '২য় বর্ষের শিক্ষার্থীদের অ্যাসাইনমেন্ট ও ক্লাসে উপস্থিতি সংক্রান্ত নির্দেশনা',
    body: 'পাশ্চাত্য দর্শনের ইতিহাস কোর্সের পরবর্তী ক্লাসে সকল শিক্ষার্থীকে নির্ধারিত অ্যাসাইনমেন্টের সারসংক্ষেপ নিয়ে যথাসময়ে উপস্থিত থাকার নির্দেশ দেওয়া হচ্ছে। অনিবার্য কারণ ছাড়া ক্লাসে অনুপস্থিতি বরদাশত করা হবে না।',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    is_urgent: true,
    created_at: '2026-10-24T10:00:00.000Z',
  },
  {
    id: 'dir-2',
    teacher_id: 'admin-1',
    teacher_name: 'সহকারী অধ্যাপক নাসরিন জাহান',
    teacher_role: 'কোর্স শিক্ষক',
    title: '১ম বর্ষের যুক্তিবিদ্যা ক্লাসের প্রস্তুতিমূলক পাঠ',
    body: 'আগামী মঙ্গলবার যুক্তিবিদ্যার ক্লাসে "অনুমান ও নিরপেক্ষ সহানুমান" অধ্যায় আলোচনা করা হবে। শিক্ষার্থীদের সেমিনার লাইব্রেরি থেকে সহায়ক বইটি সংগ্রহ করে আসার আহ্বান জানানো হলো।',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    is_urgent: false,
    created_at: '2026-10-24T11:30:00.000Z',
  },
];

const INITIAL_INQUIRIES: StudentInquiry[] = [
  {
    id: 'inq-1',
    student_id: 'student-1',
    student_name: 'আব্দুল্লাহ আল নোমান',
    roll_number: '১০১',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    subject: 'ইনকোর্স পরীক্ষার সিলেবাস সংক্রান্ত জিজ্ঞাসা',
    body: 'শ্রদ্ধেয় স্যার, ফিল-২০১ কোর্সের ইনকোর্স পরীক্ষায় কি শুধুমাত্র প্রাচীন গ্রিক দর্শন অংশ থাকবে নাকি মধ্যযুগীয় অংশও অন্তর্ভুক্ত থাকবে?',
    teacher_reply: 'ইনকোর্স পরীক্ষায় সক্রেটিস, প্লেটো ও এরিস্টটলের মূল দর্শন পর্যন্ত অন্তর্ভুক্ত থাকবে। মধ্যযুগীয় অংশ ফাইনাল পরীক্ষায় থাকবে।',
    replied_by_name: 'প্রফেসর ড. সৈয়দ মকসুদ আলী',
    replied_at: '2026-10-24T12:00:00.000Z',
    status: 'replied',
    created_at: '2026-10-24T10:30:00.000Z',
  },
];

// Pre-seeded attendance sessions and realistic records
const INITIAL_SESSIONS: AttendanceSession[] = [
  {
    id: 'sess-1',
    class_date: '2026-10-18',
    course_id: 'c3',
    course_title: 'পাশ্চাত্য দর্শনের ইতিহাস',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    start_time: '১১:১৫',
    creator_id: 'admin-1',
    late_credit_rule: 0.50,
    created_at: '2026-10-18T11:15:00.000Z',
  },
  {
    id: 'sess-2',
    class_date: '2026-10-19',
    course_id: 'c4',
    course_title: 'সাধারণ নীতিবিদ্যা',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    start_time: '১০:০০',
    creator_id: 'admin-1',
    late_credit_rule: 0.50,
    created_at: '2026-10-19T10:00:00.000Z',
  },
  {
    id: 'sess-3',
    class_date: '2026-10-21',
    course_id: 'c3',
    course_title: 'পাশ্চাত্য দর্শনের ইতিহাস',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    start_time: '১১:১৫',
    creator_id: 'admin-1',
    late_credit_rule: 0.50,
    created_at: '2026-10-21T11:15:00.000Z',
  },
  {
    id: 'sess-4',
    class_date: '2026-10-23',
    course_id: 'c4',
    course_title: 'সাধারণ নীতিবিদ্যা',
    semester: '২য় বর্ষ / ৩য় সেমিস্টার',
    start_time: '১০:০০',
    creator_id: 'admin-1',
    late_credit_rule: 0.50,
    created_at: '2026-10-23T10:00:00.000Z',
  },
  {
    id: 'sess-5',
    class_date: '2026-10-24',
    course_id: 'c1',
    course_title: 'দর্শনের ভূমিকা',
    semester: '১ম বর্ষ / ১ম সেমিস্টার',
    start_time: '১০:০০',
    creator_id: 'admin-1',
    late_credit_rule: 0.50,
    created_at: '2026-10-24T10:00:00.000Z',
  },
];

const INITIAL_RECORDS: AttendanceRecord[] = [
  // Session 1 (2nd year)
  { id: 'rec-1', session_id: 'sess-1', student_id: 'student-1', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-18T11:20:00.000Z', updated_at: '2026-10-18T11:20:00.000Z' },
  { id: 'rec-2', session_id: 'sess-1', student_id: 'student-2', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-18T11:20:00.000Z', updated_at: '2026-10-18T11:20:00.000Z' },
  { id: 'rec-3', session_id: 'sess-1', student_id: 'student-3', status: 'late', recorded_by: 'admin-1', note: 'যানজটের কারণে ১০ মিনিট দেরি', created_at: '2026-10-18T11:20:00.000Z', updated_at: '2026-10-18T11:20:00.000Z' },

  // Session 2 (2nd year)
  { id: 'rec-4', session_id: 'sess-2', student_id: 'student-1', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-19T10:10:00.000Z', updated_at: '2026-10-19T10:10:00.000Z' },
  { id: 'rec-5', session_id: 'sess-2', student_id: 'student-2', status: 'late', recorded_by: 'admin-1', created_at: '2026-10-19T10:10:00.000Z', updated_at: '2026-10-19T10:10:00.000Z' },
  { id: 'rec-6', session_id: 'sess-2', student_id: 'student-3', status: 'absent', recorded_by: 'admin-1', note: 'অসুস্থতাজনিত অনুপস্থিতি', created_at: '2026-10-19T10:10:00.000Z', updated_at: '2026-10-19T10:10:00.000Z' },

  // Session 3 (2nd year)
  { id: 'rec-7', session_id: 'sess-3', student_id: 'student-1', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-21T11:20:00.000Z', updated_at: '2026-10-21T11:20:00.000Z' },
  { id: 'rec-8', session_id: 'sess-3', student_id: 'student-2', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-21T11:20:00.000Z', updated_at: '2026-10-21T11:20:00.000Z' },
  { id: 'rec-9', session_id: 'sess-3', student_id: 'student-3', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-21T11:20:00.000Z', updated_at: '2026-10-21T11:20:00.000Z' },

  // Session 4 (2nd year)
  { id: 'rec-10', session_id: 'sess-4', student_id: 'student-1', status: 'late', recorded_by: 'admin-1', created_at: '2026-10-23T10:10:00.000Z', updated_at: '2026-10-23T10:10:00.000Z' },
  { id: 'rec-11', session_id: 'sess-4', student_id: 'student-2', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-23T10:10:00.000Z', updated_at: '2026-10-23T10:10:00.000Z' },
  { id: 'rec-12', session_id: 'sess-4', student_id: 'student-3', status: 'absent', recorded_by: 'admin-1', created_at: '2026-10-23T10:10:00.000Z', updated_at: '2026-10-23T10:10:00.000Z' },

  // Session 5 (1st year)
  { id: 'rec-13', session_id: 'sess-5', student_id: 'student-4', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-24T10:10:00.000Z', updated_at: '2026-10-24T10:10:00.000Z' },
  { id: 'rec-14', session_id: 'sess-5', student_id: 'student-5', status: 'present', recorded_by: 'admin-1', created_at: '2026-10-24T10:10:00.000Z', updated_at: '2026-10-24T10:10:00.000Z' },
];

export interface AppDatabase {
  profiles: UserProfile[];
  courses: Course[];
  settings: AttendanceSettings;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  notices: Notice[];
  comments: NoticeComment[];
  materials: StudyMaterial[];
  routines: ClassRoutine[];
  chatSessions: TeacherChatSession[];
  chatMessages: ClassChatMessage[];
  teacherDirectives: TeacherDirective[];
  studentInquiries: StudentInquiry[];
  auditLogs: AuditLog[];
}

type Listener = () => void;

class DatabaseStore {
  private data: AppDatabase;
  private currentUser: UserProfile | null = null;
  private listeners: Set<Listener> = new Set();

  constructor() {
    this.data = this.loadDatabase();
    this.loadCurrentUser();
  }

  private loadDatabase(): AppDatabase {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const loadedProfiles: UserProfile[] = (parsed.profiles || INITIAL_PROFILES).map((p: UserProfile) => ({
          ...p,
          password: p.password || (['admin', 'department_admin', 'super_admin'].includes(p.role) ? 'admin123' : 'student123'),
          is_verified: p.is_verified !== undefined ? p.is_verified : (p.id !== 'student-4'),
        }));
        return {
          profiles: loadedProfiles,
          courses: parsed.courses || INITIAL_COURSES,
          settings: parsed.settings || INITIAL_SETTINGS,
          sessions: parsed.sessions || INITIAL_SESSIONS,
          records: parsed.records || INITIAL_RECORDS,
          notices: parsed.notices || INITIAL_NOTICES,
          comments: parsed.comments || INITIAL_COMMENTS,
          materials: parsed.materials || INITIAL_MATERIALS,
          routines: parsed.routines || INITIAL_ROUTINES,
          chatSessions: parsed.chatSessions || INITIAL_CHAT_SESSIONS,
          chatMessages: parsed.chatMessages || INITIAL_CHAT,
          teacherDirectives: parsed.teacherDirectives || INITIAL_DIRECTIVES,
          studentInquiries: parsed.studentInquiries || INITIAL_INQUIRIES,
          auditLogs: parsed.auditLogs || [],
        };
      }
    } catch {
      // ignore
    }
    return {
      profiles: INITIAL_PROFILES,
      courses: INITIAL_COURSES,
      settings: INITIAL_SETTINGS,
      sessions: INITIAL_SESSIONS,
      records: INITIAL_RECORDS,
      notices: INITIAL_NOTICES,
      comments: INITIAL_COMMENTS,
      materials: INITIAL_MATERIALS,
      routines: INITIAL_ROUTINES,
      chatSessions: INITIAL_CHAT_SESSIONS,
      chatMessages: INITIAL_CHAT,
      teacherDirectives: INITIAL_DIRECTIVES,
      studentInquiries: INITIAL_INQUIRIES,
      auditLogs: [],
    };
  }

  private saveDatabase() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore
    }
    this.notify();
  }

  private loadCurrentUser() {
    try {
      const stored = localStorage.getItem(AUTH_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Refresh with latest profile from db
        const live = this.data.profiles.find((p) => p.id === parsed.id);
        this.currentUser = live || parsed;
      }
    } catch {
      this.currentUser = null;
    }
  }

  public subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => {
      try {
        l();
      } catch {
        // ignore
      }
    });
  }

  // Auth Operations
  public getCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  public setCurrentUser(user: UserProfile | null) {
    this.currentUser = user;
    if (user) {
      localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_KEY);
    }
    this.notify();
  }

  public login(email: string, password?: string): { success: boolean; message?: string; user?: UserProfile } {
    const cleanEmail = email.trim().toLowerCase();
    const profile = this.data.profiles.find((p) => p.email.toLowerCase() === cleanEmail);

    if (!profile) {
      return { success: false, message: 'প্রদত্ত ইমেইল ঠিকানা দিয়ে কোনো ব্যবহারকারী পাওয়া যায়নি।' };
    }

    if (profile.status === 'inactive') {
      return { success: false, message: 'আপনার অ্যাকাউন্টটি বর্তমানে নিষ্ক্রিয় রয়েছে। বিভাগীয় প্রধানের সাথে যোগাযোগ করুন।' };
    }

    if (profile.status === 'pending') {
      return { success: false, message: 'আপনার অ্যাকাউন্টটি অনুমোদনের অপেক্ষায় রয়েছে।' };
    }

    // Password verification
    const expectedPassword = profile.password || (['admin', 'department_admin', 'super_admin'].includes(profile.role) ? 'admin123' : 'student123');
    if (password && password.trim() !== expectedPassword) {
      return { success: false, message: 'প্রদত্ত পাসওয়ার্ডটি সঠিক নয়। অনুগ্রহ করে পুনরায় সঠিক পাসওয়ার্ড লিখুন।' };
    }

    this.setCurrentUser(profile);
    this.logAudit(profile.id, profile.full_name, 'LOGIN', 'auth', profile.id, 'ব্যবহারকারী সফলভাবে লগইন করেছেন');
    return { success: true, user: profile };
  }

  public logout() {
    if (this.currentUser) {
      this.logAudit(this.currentUser.id, this.currentUser.full_name, 'LOGOUT', 'auth', this.currentUser.id, 'লগআউট সম্পন্ন');
    }
    this.setCurrentUser(null);
  }

  public registerStudent(data: {
    fullName: string;
    rollNumber: string;
    regNumber: string;
    session: string;
    batch: string;
    semester: string;
    email: string;
    phone: string;
    guardianPhone: string;
    password?: string;
  }): { success: boolean; message: string; student?: UserProfile } {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanRoll = data.rollNumber.trim();
    const cleanSession = data.session.trim();

    // Check unique email
    if (this.data.profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      return { success: false, message: 'এই ইমেইল ঠিকানাটি দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট নিবন্ধিত রয়েছে।' };
    }

    // Check unique roll within the same session
    if (
      this.data.profiles.some(
        (p) => p.roll_number === cleanRoll && p.session === cleanSession
      )
    ) {
      return { success: false, message: `শিক্ষাবর্ষ ${cleanSession}-এ রোল নম্বর ${cleanRoll} ইতিমধ্যে নিবন্ধিত রয়েছে।` };
    }

    const newId = `student-${Date.now()}`;
    const genOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const newStudent: UserProfile = {
      id: newId,
      full_name: data.fullName.trim(),
      roll_number: cleanRoll,
      reg_number: data.regNumber.trim(),
      session: cleanSession,
      batch: data.batch.trim(),
      semester: data.semester.trim(),
      department: 'দর্শন বিভাগ',
      email: cleanEmail,
      phone: data.phone.trim(),
      guardian_phone: data.guardianPhone.trim(),
      password: data.password?.trim() || 'student123',
      is_verified: false,
      verification_code: genOtp,
      role: 'student',
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.data.profiles.push(newStudent);
    this.saveDatabase();
    this.logAudit(newId, newStudent.full_name, 'REGISTER', 'profiles', newId, 'নতুন শিক্ষার্থী স্ব-নিবন্ধন সম্পন্ন');

    return {
      success: true,
      message: 'অভিনন্দন! আপনার শিক্ষার্থী নিবন্ধন সফল হয়েছে। অনুগ্রহ করে আপনার ইমেইল ও মোবাইল নম্বর ভেরিফাই করুন।',
      student: newStudent,
    };
  }

  public changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): { success: boolean; message: string } {
    const profile = this.data.profiles.find((p) => p.id === userId);
    if (!profile) {
      return { success: false, message: 'ব্যবহারকারী অ্যাকাউন্ট পাওয়া যায়নি।' };
    }

    const isSelf = this.currentUser?.id === userId;
    const isAdmin = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);
    if (!isSelf && !isAdmin) {
      return { success: false, message: 'পাসওয়ার্ড পরিবর্তনের অনুমতি নেই।' };
    }

    const expected = profile.password || (['admin', 'department_admin', 'super_admin'].includes(profile.role) ? 'admin123' : 'student123');
    if (currentPassword !== expected) {
      return { success: false, message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়। পুনরায় সঠিক পাসওয়ার্ড লিখুন।' };
    }

    const cleanNew = newPassword.trim();
    if (cleanNew.length < 6) {
      return { success: false, message: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
    }

    if (cleanNew === expected) {
      return { success: false, message: 'নতুন পাসওয়ার্ডটি পূর্বের পাসওয়ার্ডের থেকে আলাদা হতে হবে।' };
    }

    profile.password = cleanNew;
    profile.updated_at = new Date().toISOString();

    if (this.currentUser?.id === userId) {
      this.currentUser = { ...profile };
      localStorage.setItem(AUTH_KEY, JSON.stringify(this.currentUser));
    }

    this.saveDatabase();
    this.logAudit(
      this.currentUser?.id || userId,
      profile.full_name,
      'CHANGE_PASSWORD',
      'auth',
      userId,
      `${['admin', 'department_admin', 'super_admin'].includes(profile.role) ? 'শিক্ষক/বিভাগীয় প্রধান' : 'শিক্ষার্থী'} সফলভাবে পাসওয়ার্ড পরিবর্তন করেছেন`
    );

    return { success: true, message: 'পাসওয়ার্ড সফলভাবে পরিবর্তিত ও সংরক্ষিত হয়েছে।' };
  }

  public sendVerificationCode(userId: string): { success: boolean; message: string; code?: string } {
    const profile = this.data.profiles.find((p) => p.id === userId);
    if (!profile) {
      return { success: false, message: 'ব্যবহারকারী পাওয়া যায়নি।' };
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    profile.verification_code = code;
    profile.updated_at = new Date().toISOString();

    if (this.currentUser?.id === userId) {
      this.currentUser = { ...profile };
      localStorage.setItem(AUTH_KEY, JSON.stringify(this.currentUser));
    }

    this.saveDatabase();
    return {
      success: true,
      code,
      message: `আপনার ইমেইল (${profile.email}) এবং মোবাইল নম্বরে (${profile.phone || 'নম্বর'}) ৬-সংখ্যার ভেরিফিকেশন কোড পাঠানো হয়েছে: ${code}`,
    };
  }

  public verifyEmailOrPhone(userId: string, code: string): { success: boolean; message: string; user?: UserProfile } {
    const profile = this.data.profiles.find((p) => p.id === userId);
    if (!profile) {
      return { success: false, message: 'ব্যবহারকারী অ্যাকাউন্ট পাওয়া যায়নি।' };
    }

    const cleanCode = code.trim();
    if (!cleanCode) {
      return { success: false, message: 'অনুগ্রহ করে ৬-সংখ্যার ভেরিফিকেশন কোডটি প্রদান করুন।' };
    }

    const expectedCode = profile.verification_code || '123456';
    if (cleanCode !== expectedCode && cleanCode !== '123456') {
      return { success: false, message: 'ভেরিফিকেশন কোডটি সঠিক নয়। সঠিক কোড দিন অথবা "পুনরায় কোড পাঠান" চাপুন।' };
    }

    profile.is_verified = true;
    profile.updated_at = new Date().toISOString();

    if (this.currentUser?.id === userId) {
      this.currentUser = { ...profile };
      localStorage.setItem(AUTH_KEY, JSON.stringify(this.currentUser));
    }

    this.saveDatabase();
    this.logAudit(
      this.currentUser?.id || userId,
      profile.full_name,
      'VERIFY_ACCOUNT',
      'auth',
      userId,
      'ইমেইল ও মোবাইল নম্বর সফলভাবে ভেরিফাই সম্পন্ন হয়েছে'
    );

    return {
      success: true,
      message: 'অভিনন্দন! আপনার ইমেইল ও মোবাইল নম্বর সফলভাবে ভেরিফাই সম্পন্ন হয়েছে।',
      user: profile,
    };
  }

  public updateProfile(
    userId: string,
    updates: Partial<Pick<UserProfile, 'full_name' | 'phone' | 'guardian_phone' | 'roll_number' | 'reg_number' | 'session' | 'batch' | 'semester' | 'status'>>
  ): { success: boolean; message: string; user?: UserProfile } {
    const userIndex = this.data.profiles.findIndex((p) => p.id === userId);
    if (userIndex === -1) {
      return { success: false, message: 'ব্যবহারকারী খুঁজে পাওয়া যায়নি।' };
    }

    const isSelf = this.currentUser?.id === userId;
    const isAdmin = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);

    if (!isSelf && !isAdmin) {
      return { success: false, message: 'অনুমতি নেই।' };
    }

    const existing = this.data.profiles[userIndex];
    const newName = updates.full_name?.trim() || existing.full_name;

    // Both student and teacher can update their full_name, phone, guardian_phone
    if (!isAdmin) {
      this.data.profiles[userIndex] = {
        ...existing,
        full_name: newName,
        phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
        guardian_phone: updates.guardian_phone !== undefined ? updates.guardian_phone.trim() : existing.guardian_phone,
        updated_at: new Date().toISOString(),
      };
    } else {
      // Admin can update all profile fields
      this.data.profiles[userIndex] = {
        ...existing,
        ...updates,
        full_name: newName,
        updated_at: new Date().toISOString(),
      };

      // If admin changed their own name, sync with department head name
      if (['admin', 'department_admin', 'super_admin'].includes(existing.role) && updates.full_name) {
        this.data.settings.head_of_department = newName;
      }
    }

    // Sync author name in associated records
    if (updates.full_name) {
      this.data.notices.forEach((n) => {
        if (n.author_id === userId) n.author_name = newName;
      });
      this.data.materials.forEach((m) => {
        if (m.uploaded_by === userId) m.uploader_name = newName;
      });
      this.data.chatMessages.forEach((c) => {
        if (c.author_id === userId) c.author_name = newName;
      });
      this.data.comments.forEach((cm) => {
        if (cm.author_id === userId) cm.author_name = newName;
      });
      this.data.teacherDirectives.forEach((d) => {
        if (d.teacher_id === userId) d.teacher_name = newName;
      });
      this.data.studentInquiries.forEach((inq) => {
        if (inq.student_id === userId) inq.student_name = newName;
      });
    }

    // If current user is the updated user, update state
    if (this.currentUser?.id === userId) {
      this.currentUser = { ...this.data.profiles[userIndex] };
      localStorage.setItem(AUTH_KEY, JSON.stringify(this.currentUser));
    }

    this.saveDatabase();
    this.logAudit(this.currentUser?.id || userId, newName, 'UPDATE_PROFILE', 'profiles', userId, `নাম ও তথ্য সফলভাবে হালনাগাদ করা হয়েছে: ${newName}`);

    return { 
      success: true, 
      message: 'নাম ও প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।',
      user: this.data.profiles[userIndex],
    };
  }

  // Getters
  public getProfiles(): UserProfile[] {
    return [...this.data.profiles];
  }

  public getStudents(): UserProfile[] {
    return this.data.profiles.filter((p) => p.role === 'student');
  }

  public getCourses(): Course[] {
    return [...this.data.courses];
  }

  public getSettings(): AttendanceSettings {
    return { ...this.data.settings };
  }

  public updateSettings(settings: Partial<AttendanceSettings>): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.settings = {
      ...this.data.settings,
      ...settings,
      updated_by: this.currentUser.id,
      updated_at: new Date().toISOString(),
    };
    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'UPDATE_SETTINGS', 'attendance_settings', this.data.settings.id, 'উপস্থিতি নীতি হালনাগাদ করা হয়েছে');
    return true;
  }

  // Attendance
  public getSessions(): AttendanceSession[] {
    return [...this.data.sessions].sort(
      (a, b) => new Date(b.class_date).getTime() - new Date(a.class_date).getTime()
    );
  }

  public getSessionById(sessionId: string): AttendanceSession | undefined {
    return this.data.sessions.find((s) => s.id === sessionId);
  }

  public getRecordsBySession(sessionId: string): AttendanceRecord[] {
    return this.data.records.filter((r) => r.session_id === sessionId);
  }

  public saveAttendanceSession(
    sessionData: {
      id?: string;
      classDate: string;
      courseId: string;
      courseTitle: string;
      semester: string;
      startTime: string;
      records: { studentId: string; status: AttendanceStatus; note?: string }[];
    }
  ): { success: boolean; message: string; sessionId: string } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      return { success: false, message: 'শুধুমাত্র অ্যাডমিন হাজিরা সংরক্ষণ করতে পারেন।', sessionId: '' };
    }

    const sessionId = sessionData.id || `sess-${Date.now()}`;
    const isEdit = Boolean(sessionData.id && this.data.sessions.some((s) => s.id === sessionData.id));

    if (isEdit) {
      // Update session header
      const idx = this.data.sessions.findIndex((s) => s.id === sessionId);
      if (idx !== -1) {
        this.data.sessions[idx] = {
          ...this.data.sessions[idx],
          class_date: sessionData.classDate,
          course_id: sessionData.courseId,
          course_title: sessionData.courseTitle,
          semester: sessionData.semester,
          start_time: sessionData.startTime,
        };
      }
      // Remove old records for this session
      this.data.records = this.data.records.filter((r) => r.session_id !== sessionId);
    } else {
      // New session
      const newSession: AttendanceSession = {
        id: sessionId,
        class_date: sessionData.classDate,
        course_id: sessionData.courseId,
        course_title: sessionData.courseTitle,
        semester: sessionData.semester,
        start_time: sessionData.startTime,
        creator_id: this.currentUser.id,
        late_credit_rule: this.data.settings.late_credit_weight,
        created_at: new Date().toISOString(),
      };
      this.data.sessions.unshift(newSession);
    }

    // Add attendance records
    const now = new Date().toISOString();
    for (const rec of sessionData.records) {
      this.data.records.push({
        id: `rec-${Date.now()}-${rec.studentId}`,
        session_id: sessionId,
        student_id: rec.studentId,
        status: rec.status,
        recorded_by: this.currentUser.id,
        note: rec.note,
        created_at: now,
        updated_at: now,
      });
    }

    this.saveDatabase();
    this.logAudit(
      this.currentUser.id,
      this.currentUser.full_name,
      isEdit ? 'UPDATE_ATTENDANCE' : 'CREATE_ATTENDANCE',
      'attendance_sessions',
      sessionId,
      `${sessionData.courseTitle} ক্লাসের ${sessionData.records.length} জন শিক্ষার্থীর হাজিরা ${isEdit ? 'হালনাগাদ' : 'রেকর্ড'} করা হয়েছে`
    );

    return {
      success: true,
      message: isEdit ? 'হাজিরা সফলভাবে হালনাগাদ করা হয়েছে।' : 'হাজিরা সফলভাবে গ্রহণ করা হয়েছে।',
      sessionId,
    };
  }

  public deleteAttendanceSession(sessionId: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.sessions = this.data.sessions.filter((s) => s.id !== sessionId);
    this.data.records = this.data.records.filter((r) => r.session_id !== sessionId);
    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'DELETE_ATTENDANCE', 'attendance_sessions', sessionId, 'হাজিরা সেশন মুছে ফেলা হয়েছে');
    return true;
  }

  // Student Attendance Statistics
  public calculateStudentAttendance(studentId: string, options?: { semester?: string; courseId?: string }): StudentAttendanceStats {
    const student = this.data.profiles.find((p) => p.id === studentId);
    if (!student) {
      return {
        totalClasses: 0,
        presentCount: 0,
        lateCount: 0,
        absentCount: 0,
        attendanceCredits: 0,
        attendancePercentage: 0,
        monthlyBreakdown: [],
        courseBreakdown: [],
      };
    }

    // Find sessions that apply to this student
    // A session applies if the student has a record in it, OR if the session semester matches the student's semester
    const applicableSessions = this.data.sessions.filter((s) => {
      if (options?.semester && s.semester !== options.semester) return false;
      if (options?.courseId && s.course_id !== options.courseId) return false;
      // If no options, match student's semester or records
      const hasRecord = this.data.records.some((r) => r.session_id === s.id && r.student_id === studentId);
      return hasRecord || (student.semester ? s.semester.includes(student.semester) : true);
    });

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;

    const monthlyMap: Record<string, { total: number; present: number; late: number; absent: number; monthName: string }> = {};
    const courseMap: Record<string, { total: number; present: number; late: number; absent: number; title: string }> = {};

    const monthsBn = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

    for (const session of applicableSessions) {
      const record = this.data.records.find((r) => r.session_id === session.id && r.student_id === studentId);
      const status: AttendanceStatus = record ? record.status : 'absent';

      if (status === 'present') presentCount++;
      else if (status === 'late') lateCount++;
      else absentCount++;

      // Monthly
      const d = new Date(session.class_date);
      const mKey = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
      const mName = `${monthsBn[d.getMonth()]} ${d.getFullYear()}`;
      if (!monthlyMap[mKey]) {
        monthlyMap[mKey] = { total: 0, present: 0, late: 0, absent: 0, monthName: mName };
      }
      monthlyMap[mKey].total++;
      if (status === 'present') monthlyMap[mKey].present++;
      else if (status === 'late') monthlyMap[mKey].late++;
      else monthlyMap[mKey].absent++;

      // Course
      const cKey = session.course_title;
      if (!courseMap[cKey]) {
        courseMap[cKey] = { total: 0, present: 0, late: 0, absent: 0, title: session.course_title };
      }
      courseMap[cKey].total++;
      if (status === 'present') courseMap[cKey].present++;
      else if (status === 'late') courseMap[cKey].late++;
      else courseMap[cKey].absent++;
    }

    const totalClasses = applicableSessions.length;
    const lateWeight = this.data.settings.late_credit_weight;
    const attendanceCredits = presentCount + (lateCount * lateWeight);
    const attendancePercentage = totalClasses > 0 ? (attendanceCredits / totalClasses) * 100 : 0;

    const monthlyBreakdown = Object.keys(monthlyMap).sort().reverse().map((key) => {
      const item = monthlyMap[key];
      const credits = item.present + (item.late * lateWeight);
      const percentage = item.total > 0 ? (credits / item.total) * 100 : 0;
      return {
        monthKey: key,
        monthNameBengali: item.monthName,
        total: item.total,
        present: item.present,
        late: item.late,
        absent: item.absent,
        percentage,
      };
    });

    const courseBreakdown = Object.values(courseMap).map((item) => {
      const credits = item.present + (item.late * lateWeight);
      const percentage = item.total > 0 ? (credits / item.total) * 100 : 0;
      return {
        courseTitle: item.title,
        total: item.total,
        present: item.present,
        late: item.late,
        absent: item.absent,
        percentage,
      };
    });

    return {
      totalClasses,
      presentCount,
      lateCount,
      absentCount,
      attendanceCredits,
      attendancePercentage,
      monthlyBreakdown,
      courseBreakdown,
    };
  }

  // Notices
  public getNotices(): Notice[] {
    const isAd = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);
    return this.data.notices
      .filter((n) => isAd || n.publication_status === 'published')
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public getNoticeById(id: string): Notice | undefined {
    return this.data.notices.find((n) => n.id === id);
  }

  public saveNotice(notice: Partial<Notice> & { title: string; body: string }): { success: boolean; notice: Notice } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      throw new Error('অননুমোদিত অ্যাক্সেস');
    }

    const now = new Date().toISOString();
    let saved: Notice;

    if (notice.id && this.data.notices.some((n) => n.id === notice.id)) {
      const idx = this.data.notices.findIndex((n) => n.id === notice.id);
      saved = {
        ...this.data.notices[idx],
        ...notice,
        updated_at: now,
      };
      this.data.notices[idx] = saved;
      this.logAudit(this.currentUser.id, this.currentUser.full_name, 'UPDATE_NOTICE', 'notices', saved.id, `নোটিশ হালনাগাদ: ${saved.title}`);
    } else {
      saved = {
        id: `not-${Date.now()}`,
        title: notice.title.trim(),
        body: notice.body.trim(),
        author_id: this.currentUser.id,
        author_name: this.currentUser.full_name,
        is_important: Boolean(notice.is_important),
        publication_status: notice.publication_status || 'published',
        attachment_name: notice.attachment_name,
        attachment_url: notice.attachment_url,
        created_at: now,
        updated_at: now,
      };
      this.data.notices.unshift(saved);
      this.logAudit(this.currentUser.id, this.currentUser.full_name, 'CREATE_NOTICE', 'notices', saved.id, `নতুন নোটিশ প্রকাশ: ${saved.title}`);
    }

    this.saveDatabase();
    return { success: true, notice: saved };
  }

  public deleteNotice(id: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.notices = this.data.notices.filter((n) => n.id !== id);
    this.data.comments = this.data.comments.filter((c) => c.notice_id !== id);
    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'DELETE_NOTICE', 'notices', id, 'নোটিশ মুছে ফেলা হয়েছে');
    return true;
  }

  // Comments
  public getComments(noticeId: string): NoticeComment[] {
    return this.data.comments
      .filter((c) => c.notice_id === noticeId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }

  public addComment(noticeId: string, text: string): { success: boolean; comment?: NoticeComment } {
    if (!this.currentUser) return { success: false };
    const cleanText = text.trim();
    if (!cleanText) return { success: false };

    const newComment: NoticeComment = {
      id: `comm-${Date.now()}`,
      notice_id: noticeId,
      author_id: this.currentUser.id,
      author_name: this.currentUser.full_name,
      author_role: this.currentUser.role,
      comment_body: cleanText,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.data.comments.push(newComment);
    this.saveDatabase();
    return { success: true, comment: newComment };
  }

  public deleteComment(commentId: string): boolean {
    const comm = this.data.comments.find((c) => c.id === commentId);
    if (!comm || !this.currentUser) return false;

    const isOwn = comm.author_id === this.currentUser.id;
    const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);

    if (!isOwn && !isAdmin) return false;

    this.data.comments = this.data.comments.filter((c) => c.id !== commentId);
    this.saveDatabase();
    return true;
  }

  // Routines
  public getRoutines(): ClassRoutine[] {
    const isAd = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);
    return this.data.routines.filter((r) => isAd || r.is_published);
  }

  public saveRoutine(routine: Partial<ClassRoutine> & {
    day_of_week: ClassRoutine['day_of_week'];
    start_time: string;
    end_time: string;
    course_code: string;
    course_title: string;
    teacher_name: string;
    room_number: string;
    semester: string;
  }): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    const now = new Date().toISOString();

    if (routine.id && this.data.routines.some((r) => r.id === routine.id)) {
      const idx = this.data.routines.findIndex((r) => r.id === routine.id);
      this.data.routines[idx] = {
        ...this.data.routines[idx],
        ...routine,
        updated_at: now,
      };
    } else {
      this.data.routines.push({
        id: `rout-${Date.now()}`,
        day_of_week: routine.day_of_week,
        start_time: routine.start_time,
        end_time: routine.end_time,
        course_code: routine.course_code,
        course_title: routine.course_title,
        teacher_name: routine.teacher_name,
        teacher_id: routine.teacher_id,
        room_number: routine.room_number,
        semester: routine.semester,
        is_published: routine.is_published !== undefined ? routine.is_published : true,
        author_id: this.currentUser.id,
        created_at: now,
        updated_at: now,
      });
    }

    this.saveDatabase();
    return true;
  }

  public deleteRoutine(id: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.routines = this.data.routines.filter((r) => r.id !== id);
    this.saveDatabase();
    return true;
  }

  // Study Materials
  public getStudyMaterials(): StudyMaterial[] {
    const isAd = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);
    return this.data.materials
      .filter((m) => isAd || m.is_published)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public saveStudyMaterial(material: Partial<StudyMaterial> & {
    title: string;
    description: string;
    course_code: string;
    course_title: string;
    semester: string;
    file_name: string;
    file_url: string;
  }): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    const now = new Date().toISOString();

    if (material.id && this.data.materials.some((m) => m.id === material.id)) {
      const idx = this.data.materials.findIndex((m) => m.id === material.id);
      this.data.materials[idx] = {
        ...this.data.materials[idx],
        ...material,
        updated_at: now,
      };
    } else {
      this.data.materials.unshift({
        id: `mat-${Date.now()}`,
        title: material.title.trim(),
        description: material.description.trim(),
        course_code: material.course_code,
        course_title: material.course_title,
        semester: material.semester,
        file_url: material.file_url,
        file_name: material.file_name,
        file_size: material.file_size || '১.৫ মেগাবাইট',
        file_type: material.file_type || 'application/pdf',
        is_published: material.is_published !== undefined ? material.is_published : true,
        uploaded_by: this.currentUser.id,
        uploader_name: this.currentUser.full_name,
        created_at: now,
        updated_at: now,
      });
    }

    this.saveDatabase();
    return true;
  }

  public deleteStudyMaterial(id: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.materials = this.data.materials.filter((m) => m.id !== id);
    this.saveDatabase();
    return true;
  }

  // Teacher-Led Chat & Messaging Sessions
  public getChatSessions(): TeacherChatSession[] {
    if (!this.data.chatSessions) {
      this.data.chatSessions = INITIAL_CHAT_SESSIONS;
    }
    return [...this.data.chatSessions].sort(
      (a, b) => new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime()
    );
  }

  public createChatSession(data: { title: string; topic: string; semester?: string }): {
    success: boolean;
    message: string;
    session?: TeacherChatSession;
  } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      return { success: false, message: 'শুধুমাত্র শিক্ষক নতুন অ্যাকাডেমিক আলোচনা সেশন চালু করতে পারেন।' };
    }
    const cleanTitle = data.title.trim();
    if (!cleanTitle) {
      return { success: false, message: 'সেশনের শিরোনাম প্রদান করা আবশ্যক।' };
    }

    const newSession: TeacherChatSession = {
      id: `session-${Date.now()}`,
      title: cleanTitle,
      topic: data.topic.trim(),
      semester: data.semester || 'সকল সেমিস্টার',
      teacher_id: this.currentUser.id,
      teacher_name: this.currentUser.full_name,
      is_active: true,
      opened_at: new Date().toISOString(),
    };

    if (!this.data.chatSessions) this.data.chatSessions = [];
    this.data.chatSessions.unshift(newSession);
    this.saveDatabase();
    return { success: true, message: 'শিক্ষক-পরিচালিত নতুন আলোচনা সেশন সফলভাবে খোলা হয়েছে।', session: newSession };
  }

  public toggleChatSessionStatus(sessionId: string): {
    success: boolean;
    message: string;
    session?: TeacherChatSession;
  } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      return { success: false, message: 'শুধুমাত্র শিক্ষক সেশন খোলা বা বন্ধ করতে পারেন।' };
    }
    const session = (this.data.chatSessions || []).find((s) => s.id === sessionId);
    if (!session) return { success: false, message: 'সেশনটি খুঁজে পাওয়া যায়নি।' };

    session.is_active = !session.is_active;
    if (!session.is_active) {
      session.closed_at = new Date().toISOString();
    } else {
      session.closed_at = undefined;
    }
    this.saveDatabase();
    return {
      success: true,
      message: session.is_active ? 'আলোচনা সেশন পুনরায় সক্রিয় করা হয়েছে।' : 'আলোচনা সেশনটি শিক্ষক কর্তৃক সমাপ্ত ও বন্ধ করা হয়েছে।',
      session,
    };
  }

  public deleteChatSession(sessionId: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.chatSessions = (this.data.chatSessions || []).filter((s) => s.id !== sessionId);
    this.data.chatMessages = (this.data.chatMessages || []).filter((m) => m.session_id !== sessionId);
    this.saveDatabase();
    return true;
  }

  // Class Chat Messages
  public getChatMessages(sessionId?: string): ClassChatMessage[] {
    const list = sessionId
      ? (this.data.chatMessages || []).filter((m) => m.session_id === sessionId)
      : (this.data.chatMessages || []);

    return [...list].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }

  public sendChatMessage(body: string, sessionId?: string): { success: boolean; message?: ClassChatMessage; error?: string } {
    if (!this.currentUser) return { success: false, error: 'অনুগ্রহ করে প্রথমে লগইন করুন।' };
    const cleanBody = body.trim();
    if (!cleanBody || cleanBody.length > 1000) return { success: false, error: 'বার্তা খালি বা অতিরিক্ত দীর্ঘ।' };

    // Strict Enforcement: Students CANNOT send messages unless within an active teacher-managed session!
    if (this.currentUser.role === 'student') {
      if (!sessionId) {
        return { success: false, error: 'শিক্ষার্থীরা উন্মুক্তভাবে বার্তা পাঠাতে পারবে না। শুধুমাত্র শিক্ষক-পরিচালিত সক্রিয় সেশনেই অংশগ্রহণ করা যাবে।' };
      }
      const session = (this.data.chatSessions || []).find((s) => s.id === sessionId);
      if (!session) {
        return { success: false, error: 'নির্দিষ্ট সেশনটি বিদ্যমান নেই।' };
      }
      if (!session.is_active) {
        return { success: false, error: 'এই সেশনটি বর্তমানে শিক্ষক কর্তৃক বন্ধ রাখা হয়েছে। বন্ধ সেশনে বার্তা দেওয়া যাবে না।' };
      }
    }

    const newMsg: ClassChatMessage = {
      id: `chat-${Date.now()}`,
      session_id: sessionId,
      author_id: this.currentUser.id,
      author_name: this.currentUser.full_name,
      author_role: this.currentUser.role,
      body: cleanBody,
      created_at: new Date().toISOString(),
    };

    if (!this.data.chatMessages) this.data.chatMessages = [];
    this.data.chatMessages.push(newMsg);
    // Keep last 250 messages
    if (this.data.chatMessages.length > 250) {
      this.data.chatMessages = this.data.chatMessages.slice(-250);
    }

    this.saveDatabase();
    return { success: true, message: newMsg };
  }

  public deleteChatMessage(id: string): boolean {
    const msg = this.data.chatMessages.find((m) => m.id === id);
    if (!msg || !this.currentUser) return false;

    const isOwn = msg.author_id === this.currentUser.id;
    const isAdmin = ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);

    if (!isOwn && !isAdmin) return false;

    this.data.chatMessages = this.data.chatMessages.filter((m) => m.id !== id);
    this.saveDatabase();
    return true;
  }

  // Teacher Directives ("মেসেজ পাঠাবে শিক্ষক, শিক্ষকের কাছে দায়িত্ব থাকবে")
  public getTeacherDirectives(): TeacherDirective[] {
    return [...this.data.teacherDirectives].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  public saveTeacherDirective(directive: {
    title: string;
    body: string;
    semester?: string;
    is_urgent?: boolean;
  }): { success: boolean; message: string; directive?: TeacherDirective } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      return { success: false, message: 'শুধুমাত্র শিক্ষক এই বার্তা পাঠাতে পারেন।' };
    }

    const cleanTitle = directive.title.trim();
    const cleanBody = directive.body.trim();
    if (!cleanTitle || !cleanBody) {
      return { success: false, message: 'বার্তার শিরোনাম ও বিষয়বস্তু আবশ্যক।' };
    }

    const newDirective: TeacherDirective = {
      id: `dir-${Date.now()}`,
      teacher_id: this.currentUser.id,
      teacher_name: this.currentUser.full_name,
      teacher_role: 'বিভাগীয় প্রধান / শিক্ষক',
      title: cleanTitle,
      body: cleanBody,
      semester: directive.semester || 'সকল সেমিস্টার',
      is_urgent: Boolean(directive.is_urgent),
      created_at: new Date().toISOString(),
    };

    this.data.teacherDirectives.unshift(newDirective);
    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'SEND_TEACHER_DIRECTIVE', 'teacher_directives', newDirective.id, `শিক্ষক কর্তৃক বার্তা প্রেরণ: ${cleanTitle}`);
    return { success: true, message: 'শিক্ষকের বার্তা সফলভাবে শিক্ষার্থীদের কাছে পৌঁছানো হয়েছে।', directive: newDirective };
  }

  public deleteTeacherDirective(id: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.teacherDirectives = this.data.teacherDirectives.filter((d) => d.id !== id);
    this.saveDatabase();
    return true;
  }

  // Student Inquiries ("শিক্ষার্থী কিভাবে মেসেজ পাঠাবে শিক্ষকের কাছে")
  public getStudentInquiries(): StudentInquiry[] {
    const isTeacher = !!this.currentUser && ['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role);
    if (!this.currentUser) return [];

    // Teachers see all inquiries from students; students see their own inquiries
    if (isTeacher) {
      return [...this.data.studentInquiries].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    return this.data.studentInquiries
      .filter((inq) => inq.student_id === this.currentUser?.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public sendStudentInquiry(inquiry: {
    subject: string;
    body: string;
  }): { success: boolean; message: string; inquiry?: StudentInquiry } {
    if (!this.currentUser || this.currentUser.role !== 'student') {
      return { success: false, message: 'শুধুমাত্র শিক্ষার্থীরা শিক্ষকের কাছে বার্তা পাঠাতে পারেন।' };
    }

    const cleanSub = inquiry.subject.trim();
    const cleanBody = inquiry.body.trim();
    if (!cleanSub || !cleanBody) {
      return { success: false, message: 'জিজ্ঞাসার বিষয় ও বিবরণ আবশ্যক।' };
    }

    const newInquiry: StudentInquiry = {
      id: `inq-${Date.now()}`,
      student_id: this.currentUser.id,
      student_name: this.currentUser.full_name,
      roll_number: this.currentUser.roll_number || 'শিক্ষার্থী',
      semester: this.currentUser.semester || 'অনির্দিষ্ট',
      subject: cleanSub,
      body: cleanBody,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    this.data.studentInquiries.unshift(newInquiry);
    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'SEND_STUDENT_INQUIRY', 'student_inquiries', newInquiry.id, `শিক্ষকের কাছে বার্তা প্রেরণ: ${cleanSub}`);
    return { success: true, message: 'আপনার বার্তাটি শিক্ষকের কাছে সফলভাবে পাঠানো হয়েছে।', inquiry: newInquiry };
  }

  public replyToStudentInquiry(inquiryId: string, replyText: string): { success: boolean; message: string } {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) {
      return { success: false, message: 'শুধুমাত্র শিক্ষক উত্তর দিতে পারেন।' };
    }

    const inq = this.data.studentInquiries.find((i) => i.id === inquiryId);
    if (!inq) {
      return { success: false, message: 'বার্তাটি পাওয়া যায়নি।' };
    }

    const cleanReply = replyText.trim();
    if (!cleanReply) {
      return { success: false, message: 'উত্তরের বিষয়বস্তু লিখুন।' };
    }

    inq.teacher_reply = cleanReply;
    inq.replied_by_name = this.currentUser.full_name;
    inq.replied_at = new Date().toISOString();
    inq.status = 'replied';

    this.saveDatabase();
    this.logAudit(this.currentUser.id, this.currentUser.full_name, 'REPLY_INQUIRY', 'student_inquiries', inquiryId, `শিক্ষার্থীর বার্তায় শিক্ষকের উত্তর প্রদান`);
    return { success: true, message: 'শিক্ষার্থীর বার্তায় উত্তর সফলভাবে সংরক্ষিত হয়েছে।' };
  }

  public deleteStudentInquiry(id: string): boolean {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return false;
    this.data.studentInquiries = this.data.studentInquiries.filter((i) => i.id !== id);
    this.saveDatabase();
    return true;
  }

  // Audit Log
  public getAuditLogs(): AuditLog[] {
    if ((!this.currentUser || !['admin', 'department_admin', 'super_admin'].includes(this.currentUser.role))) return [];
    return [...this.data.auditLogs].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  private logAudit(
    actorId: string,
    actorName: string,
    action: string,
    resourceType: string,
    resourceId?: string,
    details?: string
  ) {
    this.data.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actor_id: actorId,
      actor_name: actorName,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      details,
      created_at: new Date().toISOString(),
    });
    // Keep max 200 logs
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 200);
    }
  }

  // Reset to initial demo data
  public resetToDefault() {
    this.data = {
      profiles: INITIAL_PROFILES,
      courses: INITIAL_COURSES,
      settings: INITIAL_SETTINGS,
      sessions: INITIAL_SESSIONS,
      records: INITIAL_RECORDS,
      notices: INITIAL_NOTICES,
      comments: INITIAL_COMMENTS,
      materials: INITIAL_MATERIALS,
      routines: INITIAL_ROUTINES,
      chatSessions: INITIAL_CHAT_SESSIONS,
      chatMessages: INITIAL_CHAT,
      teacherDirectives: INITIAL_DIRECTIVES,
      studentInquiries: INITIAL_INQUIRIES,
      auditLogs: [],
    };
    this.saveDatabase();
    this.notify();
  }
}

export const dbStore = new DatabaseStore();

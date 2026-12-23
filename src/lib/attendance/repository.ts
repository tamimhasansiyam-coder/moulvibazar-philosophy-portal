import { supabase } from '../supabase/client';
import { AttendanceRecord, AttendanceSession, AttendanceSettings, AttendanceStatus, Course } from '../../types';
import { AcademicSessionOption, CourseOffering, loadCourseOfferings } from '../academic/offerings';

export interface AttendanceSessionSummary {
  session_id: string;
  present_count: number;
  late_count: number;
  absent_count: number;
  total_count: number;
}

export interface AttendanceWorkspace {
  courses: Course[];
  settings: AttendanceSettings;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  sessionSummaries: AttendanceSessionSummary[];
  totalSessionCount: number;
  offerings: CourseOffering[];
  academicSessions: AcademicSessionOption[];
}

export async function loadAttendanceWorkspace(): Promise<AttendanceWorkspace> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');

  const [courseResult, settingsResult, sessionResult, offeringData] = await Promise.all([
    supabase.from('courses').select('*').order('code'),
    supabase.from('attendance_settings')
      .select('id,late_credit_weight,min_attendance_threshold,department_name,head_of_department,contact_email,contact_phone,updated_by,updated_at')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('attendance_sessions')
      .select('id,class_date,course_id,course_title,semester,start_time,creator_id,late_credit_rule,created_at,course_offering_id', { count: 'exact' })
      .order('class_date', { ascending: false })
      .order('start_time', { ascending: false })
      .range(0, 99),
    loadCourseOfferings(true),
  ]);

  const firstError = courseResult.error || settingsResult.error || sessionResult.error;
  if (firstError) throw firstError;

  const offeringById = new Map<string, any>(offeringData.offerings.map((item) => [item.id, item]));

  const courses: Course[] = (courseResult.data || []).map((row: any) => ({
    id: String(row.id),
    code: String(row.code),
    title: String(row.title),
    semester: String(row.semester),
    credits: Number(row.credits ?? 4),
    is_active: row.is_active !== false,
  }));

  if (!settingsResult.data) {
    throw new Error('Supabase-এ উপস্থিতির নীতিমালা কনফিগার করা নেই। বিভাগীয় প্রশাসকের সঙ্গে যোগাযোগ করুন।');
  }
  const settings: AttendanceSettings = {
    id: String(settingsResult.data.id),
    late_credit_weight: Number(settingsResult.data.late_credit_weight),
    min_attendance_threshold: Number(settingsResult.data.min_attendance_threshold),
    department_name: String(settingsResult.data.department_name),
    head_of_department: String(settingsResult.data.head_of_department || ''),
    contact_email: String(settingsResult.data.contact_email || ''),
    contact_phone: String(settingsResult.data.contact_phone || ''),
    updated_by: settingsResult.data.updated_by ? String(settingsResult.data.updated_by) : undefined,
    updated_at: String(settingsResult.data.updated_at),
  };

  const sessions: AttendanceSession[] = (sessionResult.data || []).map((row: any) => ({
    id: String(row.id),
    class_date: String(row.class_date),
    course_id: String(row.course_id),
    course_title: String(row.course_title),
    semester: String(row.semester),
    course_offering_id: row.course_offering_id ? String(row.course_offering_id) : null,
    academic_session_id: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.academic_session_id : undefined,
    academic_session: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.session.session_name : undefined,
    year: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.year : undefined,
    start_time: String(row.start_time),
    creator_id: String(row.creator_id || ''),
    late_credit_rule: Number(row.late_credit_rule ?? 0.5),
    created_at: String(row.created_at),
  }));

  const sessionIds = sessions.map((session) => session.id);
  const summaryResult = sessionIds.length
    ? await supabase.rpc('get_attendance_session_summaries', { p_session_ids: sessionIds })
    : { data: [], error: null };
  if (summaryResult.error) throw summaryResult.error;

  const sessionSummaries: AttendanceSessionSummary[] = (summaryResult.data || []).map((row: any) => ({
    session_id: String(row.session_id),
    present_count: Number(row.present_count || 0),
    late_count: Number(row.late_count || 0),
    absent_count: Number(row.absent_count || 0),
    total_count: Number(row.total_count || 0),
  }));

  return {
    courses,
    settings,
    sessions,
    records: [],
    sessionSummaries,
    totalSessionCount: sessionResult.count || 0,
    offerings: offeringData.offerings,
    academicSessions: offeringData.sessions,
  };
}

export async function loadStudentAttendanceWorkspace(studentId: string): Promise<{
  settings: AttendanceSettings;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  offerings: CourseOffering[];
}> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  if (!studentId) throw new Error('শিক্ষার্থীর পরিচয় যাচাই করা যায়নি।');

  const [settingsResult, offeringData] = await Promise.all([
    supabase.from('attendance_settings')
      .select('id,late_credit_weight,min_attendance_threshold,department_name,head_of_department,contact_email,contact_phone,updated_by,updated_at')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    loadCourseOfferings(true),
  ]);
  if (settingsResult.error) throw settingsResult.error;
  if (!settingsResult.data) {
    throw new Error('Supabase-এ উপস্থিতির নীতিমালা কনফিগার করা নেই। বিভাগীয় প্রশাসকের সঙ্গে যোগাযোগ করুন।');
  }

  // RLS limits this query to the signed-in student's own attendance rows.
  // Read in bounded pages so a long academic history is not silently truncated.
  const recordRows: any[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('attendance_records')
      .select('id,session_id,student_id,status,recorded_by,note,created_at,updated_at')
      .eq('student_id', studentId)
      .order('session_id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data || [];
    recordRows.push(...page);
    if (page.length < pageSize) break;
  }

  const sessionIds = [...new Set(recordRows.map((row) => String(row.session_id)))];
  const sessionRows: any[] = [];
  for (let offset = 0; offset < sessionIds.length; offset += 200) {
    const batch = sessionIds.slice(offset, offset + 200);
    const { data, error } = await supabase
      .from('attendance_sessions')
      .select('id,class_date,course_id,course_title,semester,start_time,creator_id,late_credit_rule,created_at,course_offering_id')
      .in('id', batch)
      .order('class_date', { ascending: false })
      .order('start_time', { ascending: false });
    if (error) throw error;
    sessionRows.push(...(data || []));
  }

  const settings: AttendanceSettings = {
    id: String(settingsResult.data.id),
    late_credit_weight: Number(settingsResult.data.late_credit_weight),
    min_attendance_threshold: Number(settingsResult.data.min_attendance_threshold),
    department_name: String(settingsResult.data.department_name),
    head_of_department: String(settingsResult.data.head_of_department || ''),
    contact_email: String(settingsResult.data.contact_email || ''),
    contact_phone: String(settingsResult.data.contact_phone || ''),
    updated_by: settingsResult.data.updated_by ? String(settingsResult.data.updated_by) : undefined,
    updated_at: String(settingsResult.data.updated_at),
  };

  const sessions: AttendanceSession[] = sessionRows.map((row: any) => {
    const offering = row.course_offering_id
      ? offeringData.offerings.find((item) => item.id === String(row.course_offering_id))
      : undefined;
    return {
      id: String(row.id),
      class_date: String(row.class_date),
      course_id: String(row.course_id),
      course_title: String(row.course_title),
      semester: String(row.semester),
      course_offering_id: row.course_offering_id ? String(row.course_offering_id) : null,
      academic_session_id: offering?.academic_session_id,
      academic_session: offering?.session.session_name,
      year: offering?.year,
      start_time: String(row.start_time),
      creator_id: String(row.creator_id || ''),
      late_credit_rule: Number(row.late_credit_rule ?? 0.5),
      created_at: String(row.created_at),
    };
  });

  const records: AttendanceRecord[] = recordRows.map((row: any) => ({
    id: String(row.id),
    session_id: String(row.session_id),
    student_id: String(row.student_id),
    status: row.status as AttendanceStatus,
    recorded_by: String(row.recorded_by || ''),
    note: row.note ? String(row.note) : undefined,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }));

  return { settings, sessions, records, offerings: offeringData.offerings };
}

export async function loadAttendanceSessionPage(
  offset: number,
  limit: number,
  offerings: CourseOffering[]
): Promise<{
  sessions: AttendanceSession[];
  sessionSummaries: AttendanceSessionSummary[];
  totalSessionCount: number;
}> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  const pageSize = Math.min(Math.max(Math.floor(limit), 1), 100);
  const safeOffset = Math.max(Math.floor(offset), 0);
  const { data, error, count } = await supabase
    .from('attendance_sessions')
    .select('id,class_date,course_id,course_title,semester,start_time,creator_id,late_credit_rule,created_at,course_offering_id', { count: 'exact' })
    .order('class_date', { ascending: false })
    .order('start_time', { ascending: false })
    .range(safeOffset, safeOffset + pageSize - 1);
  if (error) throw error;

  const offeringById = new Map<string, any>(offerings.map((item) => [item.id, item]));
  const sessions: AttendanceSession[] = (data || []).map((row: any) => ({
    id: String(row.id),
    class_date: String(row.class_date),
    course_id: String(row.course_id),
    course_title: String(row.course_title),
    semester: String(row.semester),
    course_offering_id: row.course_offering_id ? String(row.course_offering_id) : null,
    academic_session_id: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.academic_session_id : undefined,
    academic_session: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.session.session_name : undefined,
    year: row.course_offering_id ? offeringById.get(String(row.course_offering_id))?.year : undefined,
    start_time: String(row.start_time),
    creator_id: String(row.creator_id || ''),
    late_credit_rule: Number(row.late_credit_rule ?? 0.5),
    created_at: String(row.created_at),
  }));

  const sessionIds = sessions.map((session) => session.id);
  const summaryResult = sessionIds.length
    ? await supabase.rpc('get_attendance_session_summaries', { p_session_ids: sessionIds })
    : { data: [], error: null };
  if (summaryResult.error) throw summaryResult.error;

  return {
    sessions,
    sessionSummaries: (summaryResult.data || []).map((row: any) => ({
      session_id: String(row.session_id),
      present_count: Number(row.present_count || 0),
      late_count: Number(row.late_count || 0),
      absent_count: Number(row.absent_count || 0),
      total_count: Number(row.total_count || 0),
    })),
    totalSessionCount: count || 0,
  };
}

export async function loadAttendanceSessionRecords(sessionId: string): Promise<AttendanceRecord[]> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  const rows: any[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('attendance_records')
      .select('id,session_id,student_id,status,recorded_by,note,created_at,updated_at')
      .eq('session_id', sessionId)
      .order('student_id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const pageRows = data || [];
    rows.push(...pageRows);
    if (pageRows.length < pageSize) break;
  }
  return rows.map((row: any) => ({
    id: String(row.id),
    session_id: String(row.session_id),
    student_id: String(row.student_id),
    status: row.status as AttendanceStatus,
    recorded_by: String(row.recorded_by || ''),
    note: row.note ? String(row.note) : undefined,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }));
}

export async function saveAttendanceSession(input: {
  id?: string;
  classDate: string;
  courseId: string;
  courseTitle: string;
  semester: string;
  startTime: string;
  records: { studentId: string; status: AttendanceStatus; note?: string }[];
  courseOfferingId: string;
}): Promise<string> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');

  const { data, error } = await supabase.rpc('save_attendance_session', {
    p_session_id: input.id || null,
    p_class_date: input.classDate,
    p_course_id: input.courseId,
    p_course_title: input.courseTitle,
    p_semester: input.semester,
    p_start_time: input.startTime,
    p_records: input.records.map((record) => ({
      student_id: record.studentId,
      status: record.status,
      note: record.note || '',
    })),
    p_course_offering_id: input.courseOfferingId,
  });

  if (error) throw error;
  if (!data) throw new Error('সার্ভার সেশন আইডি ফেরত দেয়নি।');
  return String(data);
}

export async function deleteAttendanceSession(sessionId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  const { error } = await supabase.from('attendance_sessions').delete().eq('id', sessionId);
  if (error) throw error;
}

export interface AttendanceAuditEvent {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  resource_type: 'attendance_session' | 'attendance_record';
  resource_id: string;
  session_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
}

export async function loadAttendanceAuditEvents(
  offset = 0,
  limit = 100
): Promise<AttendanceAuditEvent[]> {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const { data, error } = await supabase
    .from('attendance_audit_events')
    .select('id,actor_id,actor_name,actor_role,action,resource_type,resource_id,session_id,before_data,after_data,created_at')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw error;
  return (data || []).map((row: any) => ({
    id: String(row.id),
    actor_id: row.actor_id ? String(row.actor_id) : null,
    actor_name: String(row.actor_name || 'অজানা অ্যাকাউন্ট'),
    actor_role: String(row.actor_role || 'unknown'),
    action: row.action as AttendanceAuditEvent['action'],
    resource_type: row.resource_type as AttendanceAuditEvent['resource_type'],
    resource_id: String(row.resource_id),
    session_id: row.session_id ? String(row.session_id) : null,
    before_data: row.before_data || null,
    after_data: row.after_data || null,
    created_at: String(row.created_at),
  }));
}

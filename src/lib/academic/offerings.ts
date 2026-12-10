import { supabase } from '../supabase/client';

export type AcademicSessionOption = { id: string; session_name: string; is_active: boolean; available_years: number[] };
export type CourseOffering = {
  id: string;
  course_id: string;
  academic_session_id: string;
  year: number;
  is_active: boolean;
  session_is_active: boolean;
  course_is_active: boolean;
  course: { id: string; code: string; title: string; credits: number };
  session: { id: string; session_name: string };
};

function db() {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  return supabase;
}

export async function loadCourseOfferings(includeArchived = false): Promise<{ sessions: AcademicSessionOption[]; offerings: CourseOffering[] }> {
  const client = db();
  const [sessionResult, offeringResult] = await Promise.all([
    client.from('academic_sessions').select('id,session_name,is_active,available_years').order('session_name', { ascending: false }),
    client.from('course_offerings').select('id,course_id,academic_session_id,year,is_active,courses(id,code,title,credits,is_active),academic_sessions(id,session_name)').order('academic_session_id').order('year'),
  ]);
  if (sessionResult.error) throw sessionResult.error;
  if (offeringResult.error) throw offeringResult.error;
  const sessionById = new Map((sessionResult.data || []).map((item: any) => [String(item.id), item]));
  const offerings = (offeringResult.data || []).map((row: any): CourseOffering => ({
    id: String(row.id), course_id: String(row.course_id), academic_session_id: String(row.academic_session_id),
    year: Number(row.year), is_active: row.is_active !== false,
    session_is_active: sessionById.get(String(row.academic_session_id))?.is_active !== false,
    course_is_active: row.courses?.is_active !== false,
    course: { id: String(row.courses?.id || row.course_id), code: String(row.courses?.code || ''), title: String(row.courses?.title || ''), credits: Number(row.courses?.credits || 0) },
    session: { id: String(row.academic_sessions?.id || row.academic_session_id), session_name: String(row.academic_sessions?.session_name || '') },
  })).filter((item) => includeArchived || (item.is_active && item.session_is_active && item.course_is_active));
  return { sessions: (sessionResult.data || []).map((item: any) => ({ id: String(item.id), session_name: String(item.session_name), is_active: item.is_active !== false, available_years: (item.available_years || [1,2,3,4]).map(Number) })), offerings };
}

export async function manageCourseOffering(input: { action: 'save' | 'archive' | 'restore' | 'delete'; offeringId?: string; courseId?: string; sessionId?: string; year?: number }): Promise<void> {
  const { data, error } = await db().rpc('manage_course_offering', {
    p_action: input.action, p_offering_id: input.offeringId || null, p_course_id: input.courseId || null,
    p_academic_session_id: input.sessionId || null, p_year: input.year ?? null,
  });
  if (error) throw error;
  if (!data) throw new Error('সার্ভার কোর্স অফারিংয়ের আইডি ফেরত দেয়নি।');
}

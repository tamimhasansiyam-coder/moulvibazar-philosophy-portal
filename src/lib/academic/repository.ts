import { supabase } from '../supabase/client';
import { ClassRoutine, Course, StudyMaterial } from '../../types';
import { AcademicSessionOption, CourseOffering, loadCourseOfferings } from './offerings';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export interface AcademicWorkspace {
  routines: ClassRoutine[];
  materials: StudyMaterial[];
  courses: Course[];
  offerings: CourseOffering[];
  sessions: AcademicSessionOption[];
}

export async function loadAcademicWorkspace(): Promise<AcademicWorkspace> {
  const db = client();
  const [routines, materials, courses, offeringData] = await Promise.all([
    db.from('class_routines').select('*').order('day_of_week').order('start_time'),
    db.from('study_materials').select('*').order('created_at', { ascending: false }),
    db.from('courses').select('*').order('code'),
    loadCourseOfferings(true),
  ]);

  const failure = routines.error || materials.error || courses.error;
  if (failure) throw failure;

  const offeringById = new Map(offeringData.offerings.map((item) => [item.id, item]));
  const mapAcademicRow = (row: any) => {
    const offering = row.course_offering_id ? offeringById.get(String(row.course_offering_id)) : undefined;
    return offering ? {
      ...row,
      academic_session_id: offering.academic_session_id,
      academic_session: offering.session.session_name,
      year: offering.year,
      course_code: offering.course.code,
      course_title: offering.course.title,
      semester: offering.session.session_name,
    } : row;
  };
  return {
    routines: (routines.data || []).filter((row: any) => !row.course_offering_id || offeringById.has(String(row.course_offering_id))).map(mapAcademicRow) as ClassRoutine[],
    materials: (materials.data || []).filter((row: any) => !row.course_offering_id || offeringById.has(String(row.course_offering_id))).map((item) => ({
      ...mapAcademicRow(item),
      description: item.description || '',
    })) as StudyMaterial[],
    courses: (courses.data || []).filter((course: any) => course.is_active !== false) as Course[],
    offerings: offeringData.offerings,
    sessions: offeringData.sessions,
  };
}

export async function saveClassRoutine(
  routine: Omit<ClassRoutine, 'id' | 'author_id' | 'created_at' | 'updated_at'>,
  id?: string,
): Promise<ClassRoutine> {
  const db = client();
  const result = id
    ? await db.from('class_routines').update(routine).eq('id', id).select('*').single()
    : await db.from('class_routines').insert(routine).select('*').single();
  if (result.error) throw result.error;
  return result.data as ClassRoutine;
}

export async function deleteClassRoutine(id: string): Promise<void> {
  const { error } = await client().from('class_routines').delete().eq('id', id);
  if (error) throw error;
}

export async function saveStudyMaterial(
  material: Omit<StudyMaterial, 'id' | 'uploaded_by' | 'uploader_name' | 'created_at' | 'updated_at'>,
  id?: string,
): Promise<StudyMaterial> {
  const db = client();
  const result = id
    ? await db.from('study_materials').update(material).eq('id', id).select('*').single()
    : await db.from('study_materials').insert(material).select('*').single();
  if (result.error) throw result.error;
  return result.data as StudyMaterial;
}

export async function deleteStudyMaterial(id: string): Promise<void> {
  const { error } = await client().from('study_materials').delete().eq('id', id);
  if (error) throw error;
}

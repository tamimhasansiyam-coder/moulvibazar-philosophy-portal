import { supabase } from '../supabase/client';
import { ClassRoutine, Course, StudyMaterial } from '../../types';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export interface AcademicWorkspace {
  routines: ClassRoutine[];
  materials: StudyMaterial[];
  courses: Course[];
}

export async function loadAcademicWorkspace(): Promise<AcademicWorkspace> {
  const db = client();
  const [routines, materials, courses] = await Promise.all([
    db.from('class_routines').select('*').order('day_of_week').order('start_time'),
    db.from('study_materials').select('*').order('created_at', { ascending: false }),
    db.from('courses').select('*').order('code'),
  ]);

  const failure = routines.error || materials.error || courses.error;
  if (failure) throw failure;

  return {
    routines: (routines.data || []) as ClassRoutine[],
    materials: (materials.data || []).map((item) => ({
      ...item,
      description: item.description || '',
    })) as StudyMaterial[],
    courses: (courses.data || []).filter((course: any) => course.is_active !== false) as Course[],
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

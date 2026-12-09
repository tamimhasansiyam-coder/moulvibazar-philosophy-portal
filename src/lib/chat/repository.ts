import { supabase } from '../supabase/client';
import { ClassChatMessage, TeacherChatSession, TeacherDirective, UserProfile } from '../../types';

function client() {
  if (!supabase) throw new Error('Supabase সংযোগ পাওয়া যায়নি।');
  return supabase;
}

export interface ChatWorkspace {
  sessions: TeacherChatSession[];
  directives: TeacherDirective[];
}

export async function loadChatWorkspace(): Promise<ChatWorkspace> {
  const db = client();
  const [sessionResult, directiveResult] = await Promise.all([
    db.from('teacher_chat_sessions').select('*').order('opened_at', { ascending: false }),
    db.from('teacher_directives').select('*').order('created_at', { ascending: false }),
  ]);
  const failure = sessionResult.error || directiveResult.error;
  if (failure) throw failure;

  return {
    sessions: (sessionResult.data || []) as TeacherChatSession[],
    directives: (directiveResult.data || []) as TeacherDirective[],
  };
}

export async function loadSessionMessages(sessionId: string): Promise<ClassChatMessage[]> {
  const { data, error } = await client()
    .from('class_chat_messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []) as ClassChatMessage[];
}

export async function createChatSession(
  input: { title: string; topic: string; semester: string },
  user: UserProfile,
): Promise<TeacherChatSession> {
  const { data, error } = await client()
    .from('teacher_chat_sessions')
    .insert({
      title: input.title.trim(),
      topic: input.topic.trim(),
      semester: input.semester || 'সকল সেমিস্টার',
      teacher_id: user.id,
      is_active: true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as TeacherChatSession;
}

export async function setChatSessionActive(
  sessionId: string,
  isActive: boolean,
): Promise<TeacherChatSession> {
  const { data, error } = await client()
    .from('teacher_chat_sessions')
    .update({ is_active: isActive })
    .eq('id', sessionId)
    .select('*')
    .single();
  if (error) throw error;
  return data as TeacherChatSession;
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  const { error } = await client().rpc('delete_chat_session', { p_session_id: sessionId });
  if (error) throw error;
}

export async function sendClassChatMessage(
  body: string,
  sessionId: string,
  user: UserProfile,
): Promise<ClassChatMessage> {
  const cleanBody = body.trim();
  if (!cleanBody || cleanBody.length > 1000) {
    throw new Error('বার্তা খালি বা অতিরিক্ত দীর্ঘ।');
  }
  const { data, error } = await client()
    .from('class_chat_messages')
    .insert({
      session_id: sessionId,
      author_id: user.id,
      body: cleanBody,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as ClassChatMessage;
}

export async function updateClassChatMessage(id: string, body: string): Promise<ClassChatMessage> {
  const cleanBody = body.trim();
  if (!cleanBody || cleanBody.length > 1000) throw new Error('বার্তা খালি বা অতিরিক্ত দীর্ঘ।');
  const { data, error } = await client().from('class_chat_messages').update({ body: cleanBody }).eq('id', id).select('*').single();
  if (error) throw error;
  return data as ClassChatMessage;
}

export async function deleteClassChatMessage(id: string): Promise<void> {
  const { error } = await client().from('class_chat_messages').delete().eq('id', id).select('id').single();
  if (error) throw error;
}

export async function createTeacherDirective(
  input: { title: string; body: string; semester: string; is_urgent: boolean },
  user: UserProfile,
): Promise<TeacherDirective> {
  const { data, error } = await client()
    .from('teacher_directives')
    .insert({
      teacher_id: user.id,
      title: input.title.trim(),
      body: input.body.trim(),
      semester: input.semester || 'সকল সেমিস্টার',
      is_urgent: Boolean(input.is_urgent),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as TeacherDirective;
}

export async function deleteTeacherDirective(id: string): Promise<void> {
  const { error } = await client().from('teacher_directives').delete().eq('id', id);
  if (error) throw error;
}

export function subscribeChatWorkspace(onChange: () => void): () => void {
  const db = client();
  const channel = db
    .channel('academic-chat-workspace')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'teacher_chat_sessions' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'class_chat_messages' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'teacher_directives' }, onChange)
    .subscribe();

  return () => {
    void db.removeChannel(channel);
  };
}

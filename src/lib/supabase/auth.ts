import type { AuthError, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './client';

export type PortalDatabaseRole =
  | 'student'
  | 'teacher'
  | 'admin'
  | 'department_admin'
  | 'super_admin';

export type PortalAccountStatus = 'active' | 'pending' | 'inactive';

export interface PortalProfile {
  id: string;
  full_name: string;
  email: string;
  role: PortalDatabaseRole;
  status: PortalAccountStatus;
  department: string;
  roll_number: string | null;
  reg_number: string | null;
  session: string | null;
  batch: string | null;
  semester: string | null;
  phone: string | null;
  guardian_phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthenticatedPortalUser {
  authUser: User;
  session: Session;
  profile: PortalProfile;
}

export type AuthResult<T> =
  | { success: true; data: T }
  | { success: false; message: string };

const PROFILE_COLUMNS = [
  'id',
  'full_name',
  'email',
  'role',
  'status',
  'department',
  'roll_number',
  'reg_number',
  'session',
  'batch',
  'semester',
  'phone',
  'guardian_phone',
  'created_at',
  'updated_at',
].join(',');

function getClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured for this deployment.');
  }
  return supabase;
}

function normalizeProfile(value: unknown): PortalProfile | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const roles: PortalDatabaseRole[] = [
    'student',
    'teacher',
    'admin',
    'department_admin',
    'super_admin',
  ];
  const statuses: PortalAccountStatus[] = ['active', 'pending', 'inactive'];

  if (
    typeof row.id !== 'string' ||
    typeof row.full_name !== 'string' ||
    typeof row.email !== 'string' ||
    typeof row.role !== 'string' ||
    !roles.includes(row.role as PortalDatabaseRole) ||
    typeof row.status !== 'string' ||
    !statuses.includes(row.status as PortalAccountStatus) ||
    typeof row.created_at !== 'string' ||
    typeof row.updated_at !== 'string'
  ) {
    return null;
  }

  const nullableString = (field: unknown): string | null =>
    typeof field === 'string' ? field : null;

  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role as PortalDatabaseRole,
    status: row.status as PortalAccountStatus,
    department: nullableString(row.department) ?? 'দর্শন বিভাগ',
    roll_number: nullableString(row.roll_number),
    reg_number: nullableString(row.reg_number),
    session: nullableString(row.session),
    batch: nullableString(row.batch),
    semester: nullableString(row.semester),
    phone: nullableString(row.phone),
    guardian_phone: nullableString(row.guardian_phone),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function authMessage(error: AuthError | Error): string {
  if (error.message.includes('Invalid login credentials')) {
    return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।';
  }
  if (error.message.includes('Email not confirmed')) {
    return 'লগইনের আগে ইমেইল যাচাই সম্পন্ন করুন।';
  }
  return error.message;
}

async function loadPortalUser(user: User, session: Session): Promise<AuthResult<AuthenticatedPortalUser>> {
  const client = getClient();
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', user.id)
    .maybeSingle();

  if (error) return { success: false, message: error.message };
  const profile = normalizeProfile(data);
  if (!profile) {
    return {
      success: false,
      message: 'অ্যাকাউন্টের প্রোফাইল পাওয়া যায়নি অথবা প্রোফাইলের তথ্য প্রত্যাশিত কাঠামোর সঙ্গে মেলেনি।',
    };
  }

  if (profile.status !== 'active') {
    await client.auth.signOut();
    return {
      success: false,
      message: profile.status === 'pending'
        ? 'আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় রয়েছে।'
        : 'আপনার অ্যাকাউন্ট বর্তমানে নিষ্ক্রিয়।',
    };
  }

  return { success: true, data: { authUser: user, session, profile } };
}

export const supabaseAuth = {
  async signIn(email: string, password: string): Promise<AuthResult<AuthenticatedPortalUser>> {
    try {
      const client = getClient();
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) return { success: false, message: authMessage(error) };
      if (!data.user || !data.session) {
        return { success: false, message: 'লগইন সেশন তৈরি করা যায়নি।' };
      }
      return loadPortalUser(data.user, data.session);
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'লগইন করা যায়নি।' };
    }
  },

  async restoreSession(): Promise<AuthResult<AuthenticatedPortalUser> | null> {
    try {
      const client = getClient();
      const { data, error } = await client.auth.getSession();
      if (error) return { success: false, message: error.message };
      if (!data.session) return null;

      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData.user) {
        await client.auth.signOut();
        return { success: false, message: userError?.message ?? 'সেশন যাচাই করা যায়নি।' };
      }
      return loadPortalUser(userData.user, data.session);
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'সেশন পুনরুদ্ধার করা যায়নি।' };
    }
  },

  async requestPasswordReset(email: string, redirectTo?: string): Promise<AuthResult<null>> {
    try {
      const client = getClient();
      const { error } = await client.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        redirectTo ? { redirectTo } : undefined,
      );
      return error
        ? { success: false, message: authMessage(error) }
        : { success: true, data: null };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'পাসওয়ার্ড রিসেট অনুরোধ পাঠানো যায়নি।' };
    }
  },

  async signOut(): Promise<AuthResult<null>> {
    try {
      const { error } = await getClient().auth.signOut();
      return error
        ? { success: false, message: error.message }
        : { success: true, data: null };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'লগআউট করা যায়নি।' };
    }
  },

  onAuthStateChange(
    callback: (session: Session | null) => void,
  ): { unsubscribe: () => void } {
    const { data } = getClient().auth.onAuthStateChange((_event, session) => {
      callback(session);
    });
    return { unsubscribe: () => data.subscription.unsubscribe() };
  },
};

// Registration is intentionally not exposed until the live handle_new_auth_user()
// function's exact metadata contract and email-confirmation behavior are verified.

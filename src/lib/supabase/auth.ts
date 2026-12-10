import type { User } from '@supabase/supabase-js';
import { supabase } from './client';
import type { UserProfile } from '../../types';

export type AuthResult =
  | { success: true; user?: UserProfile; needsEmailConfirmation?: boolean; message?: string }
  | { success: false; message: string };

const AUTH_EMAIL_REDIRECT_URL = 'https://moulvibazar-philosophy-portal.pages.dev/';

function unavailable(): AuthResult {
  return { success: false, message: 'সার্ভার সংযোগ প্রস্তুত নয়। অনুগ্রহ করে পরে চেষ্টা করুন।' };
}

function mapProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ''),
    designation: row.designation ? String(row.designation) : undefined,
    roll_number: row.roll_number ? String(row.roll_number) : undefined,
    reg_number: row.reg_number ? String(row.reg_number) : undefined,
    session: row.session ? String(row.session) : undefined,
    batch: row.batch ? String(row.batch) : undefined,
    semester: row.semester ? String(row.semester) : undefined,
    department: String(row.department ?? 'দর্শন বিভাগ'),
    email: String(row.email ?? ''),
    phone: row.phone ? String(row.phone) : undefined,
    guardian_phone: row.guardian_phone ? String(row.guardian_phone) : undefined,
    address: row.address ? String(row.address) : undefined,
    email_verified: false,
    phone_verified: false,
    is_verified: false,
    role: row.role === 'super_admin' ? 'super_admin' : row.role === 'department_admin' || row.role === 'admin' ? 'department_admin' : row.role === 'teacher' ? 'teacher' : 'student',
    status: row.status === 'active' || row.status === 'inactive' ? row.status : 'pending',
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

async function profileFor(user: User): Promise<AuthResult> {
  if (!supabase) return unavailable();

  const { data, error } = await supabase
    .from('profiles')
    .select('id,full_name,roll_number,reg_number,session,batch,semester,department,email,phone,guardian_phone,address,role,status,created_at,updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error) return { success: false, message: 'প্রোফাইল লোড করা যায়নি: ' + error.message };
  if (!data) return { success: false, message: 'অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু প্রোফাইল পাওয়া যায়নি। বিভাগীয় প্রশাসকের সাথে যোগাযোগ করুন।' };

  const rawProfile = data as Record<string, unknown>;
  if (rawProfile.role === 'super_admin') {
    const { data: isDeveloper, error: developerCheckError } = await supabase.rpc('is_designated_developer');
    if (developerCheckError || isDeveloper !== true) {
      await supabase.auth.signOut();
      return { success: false, message: 'এই Super Admin পরিচয়টি অনুমোদিত Developer account নয়। নিরাপত্তার কারণে প্রবেশ বন্ধ করা হয়েছে।' };
    }
  }

  const profile = mapProfile(rawProfile);
  if (profile.role === 'teacher' || profile.role === 'department_admin') {
    const { data: application } = await supabase
      .from('teacher_applications')
      .select('designation')
      .eq('user_id', user.id)
      .maybeSingle();
    profile.designation = application?.designation ? String(application.designation) : undefined;
  }
  profile.email_verified = Boolean(user.email_confirmed_at);
  profile.phone_verified = Boolean(user.phone_confirmed_at);
  profile.is_verified = profile.email_verified || profile.phone_verified;
  if (profile.status === 'inactive') return { success: false, message: 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয়। বিভাগীয় প্রশাসকের সাথে যোগাযোগ করুন।' };
  if (profile.status === 'pending') return { success: false, message: 'আপনার নিবন্ধন অনুমোদনের অপেক্ষায় রয়েছে।' };
  return { success: true, user: profile };
}

export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return unavailable();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) return { success: false, message: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। ' + error.message };
  if (!data.user) return { success: false, message: 'লগইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।' };

  const result = await profileFor(data.user);
  if (!result.success) await supabase.auth.signOut();
  return result;
}

export async function signUpStudent(input: {
  fullName: string;
  rollNumber: string;
  regNumber: string;
  session: string;
  batch: string;
  semester: string;
  email: string;
  phone: string;
  guardianPhone: string;
  password: string;
}): Promise<AuthResult> {
  if (!supabase) return unavailable();

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: AUTH_EMAIL_REDIRECT_URL,
      data: {
        full_name: input.fullName.trim(),
        roll_number: input.rollNumber.trim(),
        reg_number: input.regNumber.trim(),
        session: input.session.trim(),
        batch: input.batch.trim(),
        semester: input.semester.trim(),
        department: 'দর্শন বিভাগ',
        phone: input.phone.trim(),
        guardian_phone: input.guardianPhone.trim(),
        role: 'student',
      },
    },
  });

  if (error) return { success: false, message: error.message };
  if (!data.user) return { success: false, message: 'নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।' };

  if (!data.session) {
    return {
      success: true,
      needsEmailConfirmation: true,
      message: 'নিবন্ধন গ্রহণ করা হয়েছে। আপনার দেওয়া ইমেইল ঠিকানায় একটি যাচাইকরণ লিংক পাঠানো হয়েছে।\nঅনুগ্রহ করে আপনার ইমেইলের Inbox দেখুন। সেখানে না পেলে Spam বা Junk ফোল্ডারটি পরীক্ষা করুন।\nইমেইলের লিংকে ক্লিক করে ঠিকানা যাচাই সম্পন্ন করুন। এরপর বিভাগীয় অনুমোদনের জন্য অপেক্ষা করুন।',
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return { success: false, message: 'অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু প্রোফাইল পাওয়া যায়নি। প্রশাসকের সাথে যোগাযোগ করুন।' };
  }

  if (profile.status !== 'active') {
    await supabase.auth.signOut();
    return {
      success: true,
      needsEmailConfirmation: true,
      message: 'নিবন্ধন গ্রহণ করা হয়েছে। বিভাগীয় অনুমোদন না পাওয়া পর্যন্ত লগইন করা যাবে না।',
    };
  }

  return profileFor(data.user);
}

export async function signUpTeacher(input: {
  fullName: string;
  designation: string;
  academicQualification: string;
  email: string;
  phone: string;
  password: string;
}): Promise<AuthResult> {
  if (!supabase) return unavailable();

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: AUTH_EMAIL_REDIRECT_URL,
      data: {
        account_type: 'teacher',
        full_name: input.fullName.trim(),
        designation: input.designation.trim(),
        academic_qualification: input.academicQualification.trim(),
        phone: input.phone.trim(),
      },
    },
  });

  if (error) return { success: false, message: error.message };
  if (!data.user) return { success: false, message: 'শিক্ষক আবেদন জমা হয়নি। আবার চেষ্টা করুন।' };

  if (!data.session) {
    return {
      success: true,
      needsEmailConfirmation: true,
      message: 'শিক্ষক আবেদন গ্রহণ করা হয়েছে। ইমেইল যাচাই করুন। এরপর বিভাগীয় প্রশাসকের অনুমোদনের জন্য অপেক্ষা করুন।',
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', data.user.id)
    .maybeSingle();

  await supabase.auth.signOut();
  if (profileError || !profile) {
    return { success: false, message: 'আবেদন তৈরি হয়েছে, কিন্তু প্রোফাইল পাওয়া যায়নি। প্রশাসকের সাথে যোগাযোগ করুন।' };
  }

  return {
    success: true,
    needsEmailConfirmation: true,
    message: 'শিক্ষক আবেদন জমা হয়েছে। বিভাগীয় প্রশাসকের অনুমোদন না পাওয়া পর্যন্ত লগইন করা যাবে না।',
  };
}

export async function getAuthProfileForUser(user: User): Promise<AuthResult> {
  if (!supabase) return unavailable();
  return profileFor(user);
}

export async function getCurrentAuthProfile(): Promise<AuthResult> {
  if (!supabase) return unavailable();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { success: false, message: 'লগইন সেশন পাওয়া যায়নি।' };
  return profileFor(data.user);
}

export async function signOut(): Promise<void> {
  if (supabase) await supabase.auth.signOut();
}

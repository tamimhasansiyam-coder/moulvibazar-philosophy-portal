export type UserRole = 'student' | 'teacher' | 'department_admin' | 'super_admin' | 'admin';
export type UserStatus = 'active' | 'pending' | 'inactive';
export type AttendanceStatus = 'present' | 'late' | 'absent';
export type PublicationStatus = 'published' | 'draft';

export interface UserProfile {
  id: string;
  full_name: string;
  designation?: string;
  roll_number?: string;
  reg_number?: string;
  session?: string;
  batch?: string;
  semester?: string;
  department: string;
  email: string;
  phone?: string;
  guardian_phone?: string;
  address?: string;
  password?: string;
  is_verified?: boolean;
  email_verified?: boolean;
  phone_verified?: boolean;
  verification_code?: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  semester?: string | null;
  credits: number;
  is_active?: boolean;
}

export interface AttendanceSettings {
  id: string;
  late_credit_weight: number; // e.g. 0.50 (50%), 1.0 (100%), 0.0 (0%)
  min_attendance_threshold: number; // e.g. 75%
  department_name: string;
  head_of_department: string;
  contact_email: string;
  contact_phone: string;
  updated_by?: string;
  updated_at: string;
}

export interface AttendanceSession {
  id: string;
  class_date: string; // YYYY-MM-DD
  course_id: string;
  course_title: string;
  course_offering_id?: string | null;
  academic_session_id?: string;
  academic_session?: string;
  year?: number;
  semester: string;
  start_time: string;
  creator_id: string;
  late_credit_rule: number;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  recorded_by: string;
  note?: string;
  created_at: string;
  updated_at: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  author_id: string;
  author_name: string;
  is_important: boolean;
  publication_status: PublicationStatus;
  attachment_url?: string;
  attachment_name?: string;
  created_at: string;
  updated_at: string;
}

export interface NoticeComment {
  id: string;
  notice_id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  comment_body: string;
  created_at: string;
  updated_at: string;
}

export interface StudyMaterial {
  id: string;
  title: string;
  description: string;
  course_code: string;
  course_title: string;
  semester: string;
  course_offering_id?: string | null;
  academic_session_id?: string;
  academic_session?: string;
  year?: number;
  file_url: string;
  file_name: string;
  file_size?: string;
  file_type?: string;
  is_published: boolean;
  uploaded_by: string;
  uploader_name: string;
  created_at: string;
  updated_at: string;
}

export type DayOfWeek = 'শনিবার' | 'রবিবার' | 'সোমবার' | 'মঙ্গলবার' | 'বুধবার' | 'বৃহস্পতিবার';

export interface ClassRoutine {
  id: string;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
  course_code: string;
  course_title: string;
  teacher_name: string;
  teacher_id?: string;
  room_number: string;
  semester: string;
  course_offering_id?: string | null;
  academic_session_id?: string;
  academic_session?: string;
  year?: number;
  is_published: boolean;
  author_id: string;
  created_at: string;
  updated_at: string;
}

export interface TeacherChatSession {
  id: string;
  title: string;
  topic: string;
  semester: string;
  teacher_id: string;
  teacher_name: string;
  is_active: boolean; // Managed by teacher: true = open, false = closed
  opened_at: string;
  closed_at?: string;
}

export interface ClassChatMessage {
  id: string;
  session_id?: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  body: string;
  created_at: string;
  edited_at?: string;
}

export interface TeacherDirective {
  id: string;
  teacher_id: string;
  teacher_name: string;
  teacher_role: string;
  title: string;
  body: string;
  semester: string;
  is_urgent: boolean;
  created_at: string;
}

export interface StudentInquiry {
  id: string;
  student_id: string;
  student_name: string;
  roll_number: string;
  semester: string;
  subject: string;
  body: string;
  teacher_reply?: string;
  replied_by_name?: string;
  replied_at?: string;
  status: 'pending' | 'replied';
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: string;
  created_at: string;
}

export interface StudentAttendanceStats {
  totalClasses: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  attendanceCredits: number;
  attendancePercentage: number;
  monthlyBreakdown: {
    monthKey: string;
    monthNameBengali: string;
    total: number;
    present: number;
    late: number;
    absent: number;
    percentage: number;
  }[];
  courseBreakdown: {
    courseTitle: string;
    total: number;
    present: number;
    late: number;
    absent: number;
    percentage: number;
  }[];
}

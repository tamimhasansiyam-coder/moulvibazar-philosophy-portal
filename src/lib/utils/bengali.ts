/**
 * Bengali Formatting and Linguistic Utilities
 * Moulvibazar Government College - Philosophy Department Portal
 */

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliNumber(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '০';
  const str = String(val);
  return str.replace(/[0-9]/g, (digit) => BENGALI_DIGITS[parseInt(digit, 10)] || digit);
}

export function formatBengaliPercent(val: number): string {
  if (isNaN(val)) return '০%';
  const rounded = Number.isInteger(val) ? val.toString() : val.toFixed(1);
  return `${toBengaliNumber(rounded)}%`;
}

export function formatBengaliDate(dateInput: string | Date): string {
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);

    const monthsBn = [
      'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
      'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
    ];

    const day = toBengaliNumber(d.getDate());
    const month = monthsBn[d.getMonth()];
    const year = toBengaliNumber(d.getFullYear());

    return `${day} ${month}, ${year}`;
  } catch {
    return String(dateInput);
  }
}

export function formatBengaliDateTime(dateInput: string | Date): string {
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);

    const dateStr = formatBengaliDate(d);
    let hours = d.getHours();
    const minutes = d.getMinutes();
    const period = hours >= 12 ? 'বিকাল/সন্ধ্যা' : 'সকাল';
    const periodDisplay = hours >= 12 && hours < 16 ? 'দুপুর' : period;
    if (hours > 12) hours -= 12;
    if (hours === 0) hours = 12;

    const timeStr = `${toBengaliNumber(hours)}:${toBengaliNumber(minutes.toString().padStart(2, '0'))}`;
    return `${dateStr} (${periodDisplay} ${timeStr})`;
  } catch {
    return String(dateInput);
  }
}

export function formatChatDateTime(dateInput: string | Date): string {
  try {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (Number.isNaN(date.getTime())) return String(dateInput);

    const datePart = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
    const timePart = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);

    return `${datePart}, ${timePart}`;
  } catch {
    return String(dateInput);
  }
}

export function getAttendanceStatusLabel(status: 'present' | 'late' | 'absent'): string {
  switch (status) {
    case 'present':
      return 'উপস্থিত';
    case 'late':
      return 'দেরি';
    case 'absent':
      return 'অনুপস্থিত';
    default:
      return status;
  }
}

export function getAttendanceStatusClasses(status: 'present' | 'late' | 'absent'): string {
  switch (status) {
    case 'present':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'late':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    case 'absent':
      return 'text-rose-700 bg-rose-50 border-rose-200';
    default:
      return 'text-stone-700 bg-stone-100 border-stone-200';
  }
}

export function getRoleLabel(role: 'student' | 'admin'): string {
  return role === 'admin' ? 'বিভাগীয় প্রধান / শিক্ষক' : 'শিক্ষার্থী';
}

export function getUserStatusLabel(status: 'active' | 'pending' | 'inactive'): string {
  switch (status) {
    case 'active':
      return 'সক্রিয়';
    case 'pending':
      return 'অনুমোদনাধীন';
    case 'inactive':
      return 'নিষ্ক্রিয়';
    default:
      return status;
  }
}

export function getLateCreditRuleLabel(weight: number): string {
  if (weight >= 0.99) return 'দেরিতে উপস্থিতি পূর্ণ উপস্থিতি হিসেবে গণ্য (১০০%)';
  if (weight >= 0.49 && weight <= 0.51) return 'দেরিতে উপস্থিতি অর্ধেক ক্রেডিট হিসেবে গণ্য (৫০%)';
  if (weight <= 0.01) return 'দেরিতে উপস্থিতিতে কোনো ক্রেডিট নেই (০%)';
  return `দেরিতে উপস্থিতি ${toBengaliNumber(Math.round(weight * 100))}% ক্রেডিট`;
}

/**
 * Format Bangladesh phone number to clean standard E.164 without spaces for links
 */
export function sanitizeBangladeshPhone(phone: string): string {
  let cleaned = phone.replace(/[^0-9]/g, '');
  if (cleaned.startsWith('880')) {
    // already has country code
  } else if (cleaned.startsWith('01')) {
    cleaned = '880' + cleaned.substring(1);
  } else if (cleaned.startsWith('1') && cleaned.length === 10) {
    cleaned = '88' + cleaned;
  }
  return cleaned;
}

/**
 * Generate a prefilled WhatsApp link for guardian communication
 */
export function generateGuardianWhatsAppLink(params: {
  guardianPhone: string;
  studentName: string;
  rollNumber: string;
  attendancePercent: number;
  recentAbsentCount?: number;
}): string {
  const cleanPhone = sanitizeBangladeshPhone(params.guardianPhone);
  const msg = `আসসালামু আলাইকুম। মৌলভীবাজার সরকারি কলেজের দর্শন বিভাগ থেকে অবহিত করা হচ্ছে যে, আপনার সন্তান ${params.studentName} (রোল: ${toBengaliNumber(params.rollNumber)})-এর বর্তমান ক্লাসে উপস্থিতির হার ${formatBengaliPercent(params.attendancePercent)}।${params.recentAbsentCount ? ` সম্প্রতি সে ${toBengaliNumber(params.recentAbsentCount)}টি ক্লাসে অনুপস্থিত ছিল।` : ''} শিক্ষাবর্ষের সার্বিক অগ্রগতির জন্য নিয়মিত ক্লাসে উপস্থিতি নিশ্চিত করার অনুরোধ করা হচ্ছে। ধন্যবাদ। - দর্শন বিভাগ, মৌলভীবাজার সরকারি কলেজ।`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

/**
 * Generate a prefilled SMS link for mobile devices
 */
export function generateGuardianSMSLink(params: {
  guardianPhone: string;
  studentName: string;
  rollNumber: string;
  attendancePercent: number;
}): string {
  const cleanPhone = sanitizeBangladeshPhone(params.guardianPhone);
  const msg = `মৌলভীবাজার সরকারি কলেজ দর্শন বিভাগ: আপনার সন্তান ${params.studentName} (রোল: ${toBengaliNumber(params.rollNumber)})-এর বর্তমান উপস্থিতি ${formatBengaliPercent(params.attendancePercent)}। নিয়মিত উপস্থিতি কাম্য।`;
  return `sms:${cleanPhone}?body=${encodeURIComponent(msg)}`;
}

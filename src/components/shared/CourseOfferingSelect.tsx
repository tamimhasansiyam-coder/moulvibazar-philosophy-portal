import React from 'react';
import { AcademicSessionOption, CourseOffering } from '../../lib/academic/offerings';

type Props = {
  sessions: AcademicSessionOption[];
  offerings: CourseOffering[];
  value: string;
  selectedSessionId: string;
  selectedYear: string;
  onSessionChange: (value: string) => void;
  onYearChange: (value: string) => void;
  onOfferingChange: (value: string) => void;
};

const YEARS = [
  { value: '1', label: '১ম বর্ষ' },
  { value: '2', label: '২য় বর্ষ' },
  { value: '3', label: '৩য় বর্ষ' },
  { value: '4', label: '৪র্থ বর্ষ' },
];

export const CourseOfferingSelect: React.FC<Props> = ({
  sessions, offerings, value, selectedSessionId, selectedYear,
  onSessionChange, onYearChange, onOfferingChange,
}) => {
  const selectedOffering = offerings.find((item) => item.id === value);
  const availableSessions = sessions.filter((session) =>
    session.is_active || session.id === selectedOffering?.academic_session_id
  );
  const availableOfferings = offerings.filter((item) =>
    item.academic_session_id === selectedSessionId &&
    String(item.year) === selectedYear &&
    ((item.is_active && item.session_is_active && item.course_is_active) || item.id === value)
  );

  return (
    <div className="space-y-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/70 p-3">
      <div>
        <label className="mb-1 block font-medium text-stone-700 dark:text-stone-200">সেশন নির্বাচন <span className="text-rose-600">*</span></label>
        <select required value={selectedSessionId} onChange={(event) => onSessionChange(event.target.value)}
          className="w-full rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm">
          <option value="">সেশন নির্বাচন করুন</option>
          {availableSessions.map((session) => <option key={session.id} value={session.id}>{session.session_name}{!session.is_active ? ' (আর্কাইভ)' : ''}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block font-medium text-stone-700 dark:text-stone-200">বর্ষ নির্বাচন <span className="text-rose-600">*</span></label>
        <select required value={selectedYear} disabled={!selectedSessionId} onChange={(event) => onYearChange(event.target.value)}
          className="w-full rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-stone-100 dark:disabled:bg-stone-800">
          <option value="">বর্ষ নির্বাচন করুন</option>
          {YEARS.map((year) => <option key={year.value} value={year.value}>{year.label}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block font-medium text-stone-700">কোর্স নির্বাচন <span className="text-rose-600">*</span></label>
        <select required value={value} disabled={!selectedSessionId || !selectedYear}
          onChange={(event) => onOfferingChange(event.target.value)}
          className="w-full rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-stone-100 dark:disabled:bg-stone-800">
          <option value="">{!selectedSessionId ? 'আগে সেশন নির্বাচন করুন' : !selectedYear ? 'আগে বর্ষ নির্বাচন করুন' : availableOfferings.length ? 'কোর্স নির্বাচন করুন' : 'এই সেশন ও বর্ষে কোনো সক্রিয় কোর্স নেই'}</option>
          {availableOfferings.map((item) => <option key={item.id} value={item.id}>{item.course.code} · {item.course.title}{item.id === value && (!item.is_active || !item.session_is_active || !item.course_is_active) ? ' (আর্কাইভ রেকর্ড)' : ''}</option>)}
        </select>
        {selectedSessionId && selectedYear && availableOfferings.length === 0 && (
          <p className="mt-1.5 text-xs leading-relaxed text-amber-700">এই সেশন ও বর্ষের জন্য এখনো কোনো সক্রিয় কোর্স যুক্ত হয়নি। কোর্স ও অফারিং ব্যবস্থাপনা থেকে দায়িত্বপ্রাপ্ত শিক্ষক বা বিভাগীয় প্রধান এটি যুক্ত করতে পারবেন।</p>
        )}
      </div>
    </div>
  );
};

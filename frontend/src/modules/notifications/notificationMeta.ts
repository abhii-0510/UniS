import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  CalendarClock,
  Megaphone,
  ShieldAlert,
  FileEdit,
  Bell,
  Clock,
  BookOpen,
} from 'lucide-react'

export interface NotificationCategoryMeta {
  label: string
  bg: string
  text: string
  badge: string
  Icon: React.ElementType
}

const META_MAP: Record<string, NotificationCategoryMeta> = {
  attendance_marked: {
    label: 'Attendance Recorded',
    bg: 'bg-emerald-100',
    text: 'text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  attendance_failed: {
    label: 'Verification Failed',
    bg: 'bg-rose-100',
    text: 'text-rose-700',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertTriangle,
  },
  correction_requested: {
    label: 'Correction Request',
    bg: 'bg-amber-100',
    text: 'text-amber-700',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: FileEdit,
  },
  correction_resolved: {
    label: 'Correction Update',
    bg: 'bg-emerald-100',
    text: 'text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  low_attendance_warning: {
    label: 'Low Attendance Warning',
    bg: 'bg-rose-100',
    text: 'text-rose-700',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertTriangle,
  },
  shortage_prediction: {
    label: 'AI Shortage Alert',
    bg: 'bg-violet-100',
    text: 'text-[#7655E8]',
    badge: 'bg-violet-50 text-[#7655E8] border-violet-200',
    Icon: Sparkles,
  },
  class_starting_soon: {
    label: 'Class Starting Soon',
    bg: 'bg-blue-100',
    text: 'text-blue-700',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    Icon: Clock,
  },
  class_cancelled_rescheduled: {
    label: 'Class Rescheduled',
    bg: 'bg-amber-100',
    text: 'text-amber-700',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: CalendarClock,
  },
  timetable_changed: {
    label: 'Timetable Update',
    bg: 'bg-blue-100',
    text: 'text-blue-700',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    Icon: CalendarClock,
  },
  academic_reminder: {
    label: 'Academic Reminder',
    bg: 'bg-indigo-100',
    text: 'text-[#4F46E5]',
    badge: 'bg-indigo-50 text-[#4F46E5] border-indigo-200',
    Icon: BookOpen,
  },
  university_announcement: {
    label: 'Announcement',
    bg: 'bg-emerald-100',
    text: 'text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: Megaphone,
  },
  examination_notice: {
    label: 'Examination Notice',
    bg: 'bg-amber-100',
    text: 'text-amber-800',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: BookOpen,
  },
  admin_update: {
    label: 'Admin Update',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: Bell,
  },
  system_security_alert: {
    label: 'Security Alert',
    bg: 'bg-rose-100',
    text: 'text-rose-700',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: ShieldAlert,
  },
}

export function getNotificationCategoryMeta(category?: string): NotificationCategoryMeta {
  return META_MAP[category || 'admin_update'] || META_MAP.admin_update
}

export function formatRelativeTime(iso?: string | Date): string {
  if (!iso) return ''
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return new Date(iso).toLocaleDateString()
}

import { AnnouncementModel } from '../models/Announcement.model'
import { isDbConnected } from '../config/db'
import { academicService, refId } from './academicService'
import { userService } from './userService'
import { phase5Store } from '../modules/notifications/notification.store'
import { smartReminderService } from '../modules/notifications/smartReminder.service'

/**
 * Seeds authentic system-derived Phase 5 announcements and runs initial rule-based reminders
 * directly from existing Phase 2 & Phase 3 attendance/academic records (no mock metrics).
 */
export async function seedPhase5Data(): Promise<void> {
  try {
    if (!isDbConnected() && phase5Store.seeded) return

    const [adminUser, ananyaUser, subjects, cseDept] = await Promise.all([
      userService.findByEmailOrErpId('admin@dbuu.ac.in'),
      userService.findByEmailOrErpId('faculty@dbuu.ac.in'),
      academicService.listSubjects({}),
      academicService.listDepartments({}),
    ])
    if (!adminUser) return

    const adminId = refId(adminUser)
    const ananyaId = ananyaUser ? refId(ananyaUser) : adminId
    const subDbms = subjects.find((s: any) => s.code === 'CS-301')
    const deptCse = cseDept.find((d: any) => d.code === 'CSE')

    const initialAnnouncements = [
      {
        _id: 'ann-seed-1',
        id: 'ann-seed-1',
        title: 'Mandatory 75% Attendance Policy for Odd Semester Examinations',
        content:
          '<p>All DBUU students are reminded that a minimum of <b>75% verified physical attendance</b> across theory and practical courses is required for end-semester examination eligibility.</p>',
        createdBy: adminId,
        targetType: 'university',
        targetIds: [],
        targetSection: null,
        priority: 'urgent',
        category: 'examination_notice',
        pinned: true,
        attachments: [],
        publishAt: new Date(Date.now() - 2 * 86400000),
        expiresAt: new Date(Date.now() + 45 * 86400000),
        status: 'published',
        acknowledgedBy: [],
        createdAt: new Date(Date.now() - 2 * 86400000),
        updatedAt: new Date(Date.now() - 2 * 86400000),
      },
      ...(deptCse
        ? [
            {
              _id: 'ann-seed-2',
              id: 'ann-seed-2',
              title: 'CSE Lab Geofencing & Dynamic QR Check-In Guidelines',
              content:
                '<p>Please enable device location services before entering Engineering Block A classrooms (<b>A-204 / A-205 / LAB-101</b>) and scan only the live classroom QR within 30 seconds.</p>',
              createdBy: ananyaId,
              targetType: 'department',
              targetIds: [refId(deptCse)],
              targetSection: null,
              priority: 'normal',
              category: 'university_announcement',
              pinned: false,
              attachments: [],
              publishAt: new Date(Date.now() - 86400000),
              expiresAt: new Date(Date.now() + 30 * 86400000),
              status: 'published',
              acknowledgedBy: [],
              createdAt: new Date(Date.now() - 86400000),
              updatedAt: new Date(Date.now() - 86400000),
            },
          ]
        : []),
      ...(subDbms
        ? [
            {
              _id: 'ann-seed-3',
              id: 'ann-seed-3',
              title: 'CS-301 DBMS Normalization Practice Session Scheduled',
              content:
                '<p>Review ER-to-Relational Schema exercises prior to the next scheduled DBMS lecture in <b>Room A-204</b>.</p>',
              createdBy: ananyaId,
              targetType: 'subject',
              targetIds: [refId(subDbms)],
              targetSection: 'CS-3A',
              priority: 'normal',
              category: 'academic_reminder',
              pinned: false,
              attachments: [],
              publishAt: new Date(Date.now() - 12 * 3600000),
              expiresAt: new Date(Date.now() + 14 * 86400000),
              status: 'published',
              acknowledgedBy: [],
              createdAt: new Date(Date.now() - 12 * 3600000),
              updatedAt: new Date(Date.now() - 12 * 3600000),
            },
          ]
        : []),
    ]

    if (isDbConnected()) {
      const existingAnns = await AnnouncementModel.countDocuments()
      if (existingAnns === 0) {
        await AnnouncementModel.insertMany(
          initialAnnouncements.map(({ _id: _omit, id: _omit2, ...rest }) => rest)
        )
      }
    } else if (phase5Store.announcements.length === 0) {
      phase5Store.announcements.push(...initialAnnouncements)
    }

    phase5Store.seeded = true

    // Generate authentic initial notifications strictly derived from real AttendanceSession & AI risk state
    if (isDbConnected() && process.env.NODE_ENV !== 'test') {
      void smartReminderService.runSmartReminders({ userId: adminId, role: 'admin' }).catch(() => {})
    } else {
      await smartReminderService.runSmartReminders({ userId: adminId, role: 'admin' })
    }
  } catch (err: any) {
    console.warn('Phase 5 seed warning:', err?.message)
  }
}

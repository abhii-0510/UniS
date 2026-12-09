import { academicService, timesOverlap } from './academicService'

export { timesOverlap }

export interface ConflictCheckParams {
  academicYear?: string
  program?: string
  semester?: string
  weekday: string
  startTime: string
  endTime: string
  classroomId: string
  facultyId: string
  section: string
  semesterId?: string
  excludeEntryId?: string
}

export interface ConflictResult {
  hasConflict: boolean
  conflictType?: 'classroom' | 'faculty' | 'section'
  conflictWith?: any
  message?: string
  conflicts?: any[]
}

export async function detectConflicts(params: ConflictCheckParams): Promise<ConflictResult> {
  const semesterId = params.semester || params.semesterId || ''
  if (params.academicYear && params.program && semesterId) {
    return await academicService.checkTimetableConflicts({
      academicYear: params.academicYear,
      program: params.program,
      semester: semesterId,
      section: params.section,
      subject: '',
      faculty: params.facultyId,
      classroom: params.classroomId,
      weekday: params.weekday,
      startTime: params.startTime,
      endTime: params.endTime,
      excludeEntryId: params.excludeEntryId,
    })
  }

  // Fallback raw interval check if only day/room/faculty/section supplied
  const sameDay = await academicService.listTimetable({ weekday: params.weekday, status: 'active' })
  for (const entry of sameDay) {
    const entryId = entry._id?.toString() || entry.id
    if (params.excludeEntryId && entryId === params.excludeEntryId) continue
    if (!timesOverlap(params.startTime, params.endTime, entry.startTime, entry.endTime)) continue

    const rId = entry.classroom?._id?.toString() || entry.classroom?.toString()
    if (rId === params.classroomId) {
      return {
        hasConflict: true,
        conflictType: 'classroom',
        conflictWith: entry,
        message: `Classroom is already booked from ${entry.startTime}–${entry.endTime} on ${params.weekday}.`,
      }
    }

    const fId = entry.faculty?._id?.toString() || entry.faculty?.toString()
    if (fId === params.facultyId) {
      return {
        hasConflict: true,
        conflictType: 'faculty',
        conflictWith: entry,
        message: `Faculty has another class from ${entry.startTime}–${entry.endTime} on ${params.weekday}.`,
      }
    }

    const sId = entry.semester?._id?.toString() || entry.semester?.toString()
    if (sId === semesterId && entry.section?.toUpperCase() === params.section.toUpperCase()) {
      return {
        hasConflict: true,
        conflictType: 'section',
        conflictWith: entry,
        message: `Section ${params.section} already has a class from ${entry.startTime}–${entry.endTime} on ${params.weekday}.`,
      }
    }
  }

  return { hasConflict: false }
}

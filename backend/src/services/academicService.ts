import { DepartmentModel } from '../models/Department.model'
import { ProgramModel } from '../models/Program.model'
import { AcademicYearModel } from '../models/AcademicYear.model'
import { SemesterModel } from '../models/Semester.model'
import { SubjectModel } from '../models/Subject.model'
import { ClassroomModel } from '../models/Classroom.model'
import { EnrollmentModel } from '../models/Enrollment.model'
import { TimetableEntryModel } from '../models/TimetableEntry.model'
import { isDbConnected } from '../config/db'
import { userService } from './userService'
import { v4 as uuidv4 } from 'uuid'

let timetableEventHook: ((event: any) => Promise<void> | void) | null = null
export function registerTimetableEventHook(fn: (event: any) => Promise<void> | void) {
  timetableEventHook = fn
}
function fireTimetableEvent(event: any) {
  if (timetableEventHook) {
    Promise.resolve(timetableEventHook(event)).catch(() => {})
  }
}

export class AppValidationError extends Error {
  statusCode: number
  details?: any
  constructor(message: string, statusCode = 400, details?: any) {
    super(message)
    this.statusCode = statusCode
    this.details = details
  }
}

export function refId(val: any): string {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (val._id) return val._id.toString()
  if (val.id) return val.id.toString()
  return val.toString()
}

export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  // Open interval overlap: adjacent times (e.g. 09:00-10:00 and 10:00-11:00) do NOT conflict
  return startA < endB && endA > startB
}

export function datesOverlap(startA: Date | string, endA: Date | string, startB: Date | string, endB: Date | string): boolean {
  const sA = new Date(startA).getTime()
  const eA = new Date(endA).getTime()
  const sB = new Date(startB).getTime()
  const eB = new Date(endB).getTime()
  return sA < eB && eA > sB
}

const WEEKDAY_ORDER: Record<string, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
}

export interface ActivityLog {
  id: string
  action: string
  entity: string
  detail: string
  timestamp: Date
}

// ─── Unified Memory Store for Hybrid Execution ────────────────────────────────
const store = {
  departments: [] as any[],
  programs: [] as any[],
  academicYears: [] as any[],
  semesters: [] as any[],
  subjects: [] as any[],
  classrooms: [] as any[],
  enrollments: [] as any[],
  timetable: [] as any[],
  activities: [
    {
      id: 'act-1',
      action: 'Activated',
      entity: 'Academic Year',
      detail: '2026-27 marked as current active session',
      timestamp: new Date(Date.now() - 1000 * 60 * 45),
    },
    {
      id: 'act-2',
      action: 'Scheduled',
      entity: 'Timetable',
      detail: 'CS-301 DBMS lectures mapped to Room A-204',
      timestamp: new Date(Date.now() - 1000 * 60 * 120),
    },
    {
      id: 'act-3',
      action: 'Enrolled',
      entity: 'Enrollment',
      detail: 'B.Tech CSE Semester 3 Section CS-3A roster synced',
      timestamp: new Date(Date.now() - 1000 * 60 * 240),
    },
  ] as ActivityLog[],
}

function logActivity(action: string, entity: string, detail: string) {
  store.activities.unshift({
    id: `act-${uuidv4().slice(0, 8)}`,
    action,
    entity,
    detail,
    timestamp: new Date(),
  })
  if (store.activities.length > 25) store.activities.length = 25
}

function genId(prefix: string) {
  return `${prefix}-${uuidv4().slice(0, 8)}`
}

function isValidTimeFormat(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
}

export const academicService = {
  store,

  // ─── Helpers for memory hydration ──────────────────────────────────────────
  async _userMap() {
    const users = await userService.getAllUsersRaw()
    const map = new Map<string, any>()
    for (const u of users) {
      map.set(refId(u), {
        _id: refId(u),
        id: refId(u),
        name: u.name,
        email: u.email,
        erpId: u.erpId,
        role: u.role,
        department: u.department,
        phone: u.phone,
        status: u.status,
      })
    }
    return map
  },

  // ─── UNIVERSITY OVERVIEW ───────────────────────────────────────────────────
  async getUniversityOverview() {
    const [depts, progs, years, semesters, subjects, classrooms, enrollments, timetable, users] =
      await Promise.all([
        this.listDepartments({}),
        this.listPrograms({}),
        this.listAcademicYears(),
        this.listSemesters({}),
        this.listSubjects({}),
        this.listClassrooms({}),
        this.listEnrollments({}),
        this.listTimetable({}),
        userService.getAllUsersRaw(),
      ])

    const activeYear = years.find((y: any) => y.isActive || y.status === 'active') || years[0] || null
    const activeSemester = semesters.find((s: any) => s.status === 'active') || semesters[0] || null
    const studentCount = users.filter((u) => u.role === 'student').length
    const facultyCount = users.filter((u) => u.role === 'faculty' || u.role === 'employee').length

    return {
      totalDepartments: depts.length,
      activeDepartments: depts.filter((d: any) => d.status === 'active').length,
      totalPrograms: progs.length,
      totalSubjects: subjects.length,
      totalStudents: Math.max(studentCount, enrollments.length),
      registeredStudents: studentCount,
      enrolledRecords: enrollments.length,
      totalFaculty: facultyCount,
      totalClassrooms: classrooms.length,
      totalTimetableEntries: timetable.length,
      activeAcademicYear: activeYear,
      activeSemester,
      recentActivities: store.activities.slice(0, 10),
    }
  },

  // ─── DEPARTMENTS ───────────────────────────────────────────────────────────
  async listDepartments(filters: { search?: string; status?: string }) {
    const { search = '', status = '' } = filters
    let depts: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (status) q.status = status
      if (search) q.$or = [{ name: new RegExp(search, 'i') }, { code: new RegExp(search, 'i') }]
      depts = await DepartmentModel.find(q).populate('headOfDept', 'name email erpId').sort({ name: 1 }).lean()
    } else {
      const uMap = await this._userMap()
      depts = store.departments
        .filter((d) => (!status || d.status === status))
        .filter((d) =>
          !search ||
          d.name.toLowerCase().includes(search.toLowerCase()) ||
          d.code.toLowerCase().includes(search.toLowerCase())
        )
        .map((d) => ({
          ...d,
          headOfDept: d.headOfDept ? uMap.get(refId(d.headOfDept)) || d.headOfDept : null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }

    // Attach lightweight summary counts
    const [progs, subjects, users] = await Promise.all([
      this.listProgramsRaw(),
      this.listSubjectsRaw(),
      userService.getAllUsersRaw(),
    ])

    return depts.map((d: any) => {
      const id = refId(d)
      const deptUsers = users.filter(
        (u) => u.department?.toLowerCase() === d.name.toLowerCase() || u.department === id
      )
      return {
        ...d,
        programsCount: progs.filter((p) => refId(p.department) === id).length,
        subjectsCount: subjects.filter((s) => refId(s.department) === id).length,
        facultyCount: deptUsers.filter((u) => u.role === 'faculty' || u.role === 'employee').length,
        studentCount: deptUsers.filter((u) => u.role === 'student').length,
      }
    })
  },

  async getDepartmentById(id: string) {
    let dept: any = null
    if (isDbConnected()) {
      dept = await DepartmentModel.findById(id).populate('headOfDept', 'name email erpId').lean()
    } else {
      const found = store.departments.find((d) => refId(d) === id)
      if (found) {
        const uMap = await this._userMap()
        dept = {
          ...found,
          headOfDept: found.headOfDept ? uMap.get(refId(found.headOfDept)) || found.headOfDept : null,
        }
      }
    }
    if (!dept) return null

    const [programs, subjects, classrooms, users] = await Promise.all([
      this.listPrograms({ department: id }),
      this.listSubjects({ department: id }),
      this.listClassrooms({}),
      userService.getAllUsersRaw(),
    ])

    const deptUsers = users.filter(
      (u) => u.department?.toLowerCase() === dept.name.toLowerCase() || u.department === id
    )
    const facultyMembers = deptUsers.filter((u) => u.role === 'faculty' || u.role === 'employee')
    const studentCount = deptUsers.filter((u) => u.role === 'student').length

    return {
      ...dept,
      programs,
      subjects,
      facultyMembers,
      studentCount,
      classrooms,
    }
  },

  async createDepartment(data: any) {
    if (!data.name || !data.code) {
      throw new AppValidationError('Department name and code are required.', 400)
    }
    const cleanCode = data.code.trim().toUpperCase()

    if (isDbConnected()) {
      const existing = await DepartmentModel.findOne({ code: cleanCode })
      if (existing) throw new AppValidationError(`Department code "${cleanCode}" already exists.`, 409)
      const created = await DepartmentModel.create({
        ...data,
        code: cleanCode,
        headOfDept: data.headOfDept || null,
      })
      logActivity('Created', 'Department', `${created.name} (${cleanCode})`)
      return await DepartmentModel.findById(created._id).populate('headOfDept', 'name email erpId').lean()
    }

    const existing = store.departments.find((d) => d.code.toUpperCase() === cleanCode)
    if (existing) throw new AppValidationError(`Department code "${cleanCode}" already exists.`, 409)

    const id = genId('dept')
    const newDept = {
      _id: id,
      id,
      name: data.name.trim(),
      code: cleanCode,
      description: data.description || '',
      headOfDept: data.headOfDept || null,
      contactEmail: data.contactEmail || '',
      contactPhone: data.contactPhone || '',
      status: data.status || 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.departments.push(newDept)
    logActivity('Created', 'Department', `${newDept.name} (${cleanCode})`)
    return newDept
  },

  async updateDepartment(id: string, data: any) {
    const cleanUpdates: any = {}
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) cleanUpdates[k] = k === 'code' && typeof v === 'string' ? v.trim().toUpperCase() : v
    }
    if (cleanUpdates.headOfDept === '') cleanUpdates.headOfDept = null

    if (isDbConnected()) {
      if (cleanUpdates.code) {
        const dup = await DepartmentModel.findOne({ code: cleanUpdates.code, _id: { $ne: id } })
        if (dup) throw new AppValidationError(`Department code "${cleanUpdates.code}" already exists.`, 409)
      }
      const updated = await DepartmentModel.findByIdAndUpdate(id, { $set: cleanUpdates }, { new: true })
        .populate('headOfDept', 'name email erpId')
        .lean()
      if (!updated) return null
      logActivity('Updated', 'Department', updated.name)
      return updated
    }

    const idx = store.departments.findIndex((d) => refId(d) === id)
    if (idx === -1) return null
    if (cleanUpdates.code) {
      const dup = store.departments.find((d) => d.code.toUpperCase() === cleanUpdates.code && refId(d) !== id)
      if (dup) throw new AppValidationError(`Department code "${cleanUpdates.code}" already exists.`, 409)
    }
    store.departments[idx] = { ...store.departments[idx], ...cleanUpdates, updatedAt: new Date() }
    logActivity('Updated', 'Department', store.departments[idx].name)
    return store.departments[idx]
  },

  async toggleDepartmentStatus(id: string) {
    if (isDbConnected()) {
      const dept = await DepartmentModel.findById(id)
      if (!dept) return null
      dept.status = dept.status === 'active' ? 'inactive' : 'active'
      await dept.save()
      logActivity('Status Updated', 'Department', `${dept.name} → ${dept.status}`)
      return await DepartmentModel.findById(id).populate('headOfDept', 'name email erpId').lean()
    }
    const idx = store.departments.findIndex((d) => refId(d) === id)
    if (idx === -1) return null
    store.departments[idx].status = store.departments[idx].status === 'active' ? 'inactive' : 'active'
    store.departments[idx].updatedAt = new Date()
    logActivity('Status Updated', 'Department', `${store.departments[idx].name} → ${store.departments[idx].status}`)
    return store.departments[idx]
  },

  async deleteDepartment(id: string) {
    const dept = await this.getDepartmentById(id)
    if (!dept) return false

    const [progs, subjects, users] = await Promise.all([
      this.listProgramsRaw(),
      this.listSubjectsRaw(),
      userService.getAllUsersRaw(),
    ])

    const linkedPrograms = progs.filter((p) => refId(p.department) === id).length
    const linkedSubjects = subjects.filter((s) => refId(s.department) === id).length
    const linkedUsers = users.filter(
      (u) => u.department?.toLowerCase() === dept.name.toLowerCase() || u.department === id
    ).length

    if (linkedPrograms > 0 || linkedSubjects > 0 || linkedUsers > 0) {
      const reasons: string[] = []
      if (linkedPrograms > 0) reasons.push(`${linkedPrograms} program(s)`)
      if (linkedSubjects > 0) reasons.push(`${linkedSubjects} subject(s)`)
      if (linkedUsers > 0) reasons.push(`${linkedUsers} user(s)`)
      throw new AppValidationError(
        `Cannot delete department "${dept.name}": currently linked with ${reasons.join(', ')}. Reassign or remove dependencies first.`,
        409
      )
    }

    if (isDbConnected()) {
      await DepartmentModel.findByIdAndDelete(id)
    } else {
      store.departments = store.departments.filter((d) => refId(d) !== id)
    }
    logActivity('Deleted', 'Department', dept.name)
    return true
  },

  // ─── PROGRAMS ──────────────────────────────────────────────────────────────
  async listProgramsRaw() {
    if (isDbConnected()) return await ProgramModel.find().lean()
    return store.programs
  },

  async listPrograms(filters: { department?: string; status?: string; degreeType?: string; search?: string }) {
    const { department = '', status = '', degreeType = '', search = '' } = filters
    let list: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (department) q.department = department
      if (status) q.status = status
      if (degreeType) q.degreeType = degreeType
      if (search) q.$or = [{ name: new RegExp(search, 'i') }, { code: new RegExp(search, 'i') }]
      list = await ProgramModel.find(q).populate('department', 'name code').sort({ name: 1 }).lean()
    } else {
      const deptMap = new Map(store.departments.map((d) => [refId(d), { _id: refId(d), id: refId(d), name: d.name, code: d.code }]))
      list = store.programs
        .filter((p) => (!department || refId(p.department) === department))
        .filter((p) => (!status || p.status === status))
        .filter((p) => (!degreeType || p.degreeType === degreeType))
        .filter((p) =>
          !search ||
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.code.toLowerCase().includes(search.toLowerCase())
        )
        .map((p) => ({
          ...p,
          department: deptMap.get(refId(p.department)) || p.department,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }

    const [subjects, enrollments] = await Promise.all([this.listSubjectsRaw(), this.listEnrollmentsRaw()])
    return list.map((p) => {
      const pid = refId(p)
      return {
        ...p,
        subjectsCount: subjects.filter((s) => refId(s.program) === pid).length,
        enrolledStudentsCount: enrollments.filter((e) => refId(e.program) === pid && e.status === 'active').length,
      }
    })
  },

  async getProgramById(id: string) {
    let prog: any = null
    if (isDbConnected()) {
      prog = await ProgramModel.findById(id).populate('department', 'name code').lean()
    } else {
      const found = store.programs.find((p) => refId(p) === id)
      if (found) {
        const dept = store.departments.find((d) => refId(d) === refId(found.department))
        prog = { ...found, department: dept ? { _id: refId(dept), id: refId(dept), name: dept.name, code: dept.code } : found.department }
      }
    }
    if (!prog) return null

    const [semesters, subjects, enrollments] = await Promise.all([
      this.listSemesters({ program: id }),
      this.listSubjects({ program: id }),
      this.listEnrollments({ program: id }),
    ])

    return {
      ...prog,
      semesters,
      subjects,
      enrollments,
    }
  },

  async createProgram(data: any) {
    if (!data.name || !data.code || !data.department || !data.degreeType) {
      throw new AppValidationError('Name, code, department and degreeType are required.', 400)
    }
    const cleanCode = data.code.trim().toUpperCase()
    const deptExists = await this.getDepartmentById(refId(data.department))
    if (!deptExists) throw new AppValidationError('Referenced department does not exist.', 404)

    if (isDbConnected()) {
      const existing = await ProgramModel.findOne({ code: cleanCode })
      if (existing) throw new AppValidationError(`Program code "${cleanCode}" already exists.`, 409)
      const created = await ProgramModel.create({
        ...data,
        code: cleanCode,
        duration: Number(data.duration) || 4,
        totalSemesters: Number(data.totalSemesters) || 8,
      })
      logActivity('Created', 'Program', `${created.name} (${cleanCode})`)
      return await ProgramModel.findById(created._id).populate('department', 'name code').lean()
    }

    const existing = store.programs.find((p) => p.code.toUpperCase() === cleanCode)
    if (existing) throw new AppValidationError(`Program code "${cleanCode}" already exists.`, 409)

    const id = genId('prog')
    const newProg = {
      _id: id,
      id,
      name: data.name.trim(),
      code: cleanCode,
      degreeType: data.degreeType,
      department: refId(data.department),
      duration: Number(data.duration) || 4,
      totalSemesters: Number(data.totalSemesters) || 8,
      description: data.description || '',
      status: data.status || 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.programs.push(newProg)
    logActivity('Created', 'Program', `${newProg.name} (${cleanCode})`)
    return {
      ...newProg,
      department: { _id: refId(deptExists), id: refId(deptExists), name: deptExists.name, code: deptExists.code },
    }
  },

  async updateProgram(id: string, data: any) {
    const cleanUpdates: any = {}
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) {
        if (k === 'code' && typeof v === 'string') cleanUpdates[k] = v.trim().toUpperCase()
        else if (k === 'duration' || k === 'totalSemesters') cleanUpdates[k] = Number(v)
        else cleanUpdates[k] = v
      }
    }

    if (isDbConnected()) {
      if (cleanUpdates.code) {
        const dup = await ProgramModel.findOne({ code: cleanUpdates.code, _id: { $ne: id } })
        if (dup) throw new AppValidationError(`Program code "${cleanUpdates.code}" already exists.`, 409)
      }
      const updated = await ProgramModel.findByIdAndUpdate(id, { $set: cleanUpdates }, { new: true })
        .populate('department', 'name code')
        .lean()
      if (!updated) return null
      logActivity('Updated', 'Program', updated.name)
      return updated
    }

    const idx = store.programs.findIndex((p) => refId(p) === id)
    if (idx === -1) return null
    if (cleanUpdates.code) {
      const dup = store.programs.find((p) => p.code.toUpperCase() === cleanUpdates.code && refId(p) !== id)
      if (dup) throw new AppValidationError(`Program code "${cleanUpdates.code}" already exists.`, 409)
    }
    store.programs[idx] = { ...store.programs[idx], ...cleanUpdates, updatedAt: new Date() }
    const dept = store.departments.find((d) => refId(d) === refId(store.programs[idx].department))
    logActivity('Updated', 'Program', store.programs[idx].name)
    return {
      ...store.programs[idx],
      department: dept ? { _id: refId(dept), id: refId(dept), name: dept.name, code: dept.code } : store.programs[idx].department,
    }
  },

  async deleteProgram(id: string) {
    const prog = await this.getProgramById(id)
    if (!prog) return false

    const [sems, subs, enrolls] = await Promise.all([
      this.listSemestersRaw(),
      this.listSubjectsRaw(),
      this.listEnrollmentsRaw(),
    ])
    const linkedSems = sems.filter((s) => refId(s.program) === id).length
    const linkedSubs = subs.filter((s) => refId(s.program) === id).length
    const linkedEnrolls = enrolls.filter((e) => refId(e.program) === id).length

    if (linkedSems > 0 || linkedSubs > 0 || linkedEnrolls > 0) {
      throw new AppValidationError(
        `Cannot delete program "${prog.name}": linked with ${linkedSems} semester(s), ${linkedSubs} subject(s), and ${linkedEnrolls} enrollment(s).`,
        409
      )
    }

    if (isDbConnected()) await ProgramModel.findByIdAndDelete(id)
    else store.programs = store.programs.filter((p) => refId(p) !== id)
    logActivity('Deleted', 'Program', prog.name)
    return true
  },

  // ─── ACADEMIC YEARS ────────────────────────────────────────────────────────
  async listAcademicYears() {
    if (isDbConnected()) return await AcademicYearModel.find().sort({ startDate: -1 }).lean()
    return [...store.academicYears].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
  },

  async getAcademicYearById(id: string) {
    if (isDbConnected()) return await AcademicYearModel.findById(id).lean()
    return store.academicYears.find((y) => refId(y) === id) || null
  },

  async createAcademicYear(data: any) {
    if (!data.name || !data.startDate || !data.endDate) {
      throw new AppValidationError('Name, startDate and endDate are required.', 400)
    }
    const start = new Date(data.startDate)
    const end = new Date(data.endDate)
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
      throw new AppValidationError('End date must be strictly after start date.', 400)
    }
    const cleanName = data.name.trim()
    const isActive = data.status === 'active' || data.isActive === true

    if (isDbConnected()) {
      const existing = await AcademicYearModel.findOne({ name: cleanName })
      if (existing) throw new AppValidationError(`Academic year "${cleanName}" already exists.`, 409)
      if (isActive) {
        await AcademicYearModel.updateMany({ isActive: true }, { $set: { isActive: false, status: 'completed' } })
      }
      const created = await AcademicYearModel.create({
        name: cleanName,
        startDate: start,
        endDate: end,
        status: isActive ? 'active' : data.status || 'upcoming',
        isActive,
      })
      logActivity('Created', 'Academic Year', cleanName)
      return created.toJSON()
    }

    const existing = store.academicYears.find((y) => y.name.toLowerCase() === cleanName.toLowerCase())
    if (existing) throw new AppValidationError(`Academic year "${cleanName}" already exists.`, 409)
    if (isActive) {
      store.academicYears = store.academicYears.map((y) => ({
        ...y,
        isActive: false,
        status: y.status === 'active' ? 'completed' : y.status,
      }))
    }
    const id = genId('ay')
    const newYear = {
      _id: id,
      id,
      name: cleanName,
      startDate: start,
      endDate: end,
      status: isActive ? 'active' : data.status || 'upcoming',
      isActive,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.academicYears.push(newYear)
    logActivity('Created', 'Academic Year', cleanName)
    return newYear
  },

  async updateAcademicYear(id: string, data: any) {
    const current = await this.getAcademicYearById(id)
    if (!current) return null

    const nextStart = data.startDate ? new Date(data.startDate) : new Date(current.startDate)
    const nextEnd = data.endDate ? new Date(data.endDate) : new Date(current.endDate)
    if (nextStart >= nextEnd) {
      throw new AppValidationError('End date must be strictly after start date.', 400)
    }

    if (isDbConnected()) {
      const updated = await AcademicYearModel.findByIdAndUpdate(id, { $set: data }, { new: true }).lean()
      logActivity('Updated', 'Academic Year', updated?.name || id)
      return updated
    }

    const idx = store.academicYears.findIndex((y) => refId(y) === id)
    store.academicYears[idx] = { ...store.academicYears[idx], ...data, updatedAt: new Date() }
    logActivity('Updated', 'Academic Year', store.academicYears[idx].name)
    return store.academicYears[idx]
  },

  async activateAcademicYear(id: string) {
    const target = await this.getAcademicYearById(id)
    if (!target) return null

    if (isDbConnected()) {
      await AcademicYearModel.updateMany(
        { _id: { $ne: id }, isActive: true },
        { $set: { isActive: false, status: 'completed' } }
      )
      await AcademicYearModel.updateMany({ _id: { $ne: id } }, { $set: { isActive: false } })
      const updated = await AcademicYearModel.findByIdAndUpdate(
        id,
        { $set: { isActive: true, status: 'active' } },
        { new: true }
      ).lean()
      logActivity('Activated', 'Academic Year', target.name)
      return updated
    }

    store.academicYears = store.academicYears.map((y) => {
      if (refId(y) === id) {
        return { ...y, isActive: true, status: 'active', updatedAt: new Date() }
      }
      return {
        ...y,
        isActive: false,
        status: y.status === 'active' ? 'completed' : y.status,
        updatedAt: new Date(),
      }
    })
    logActivity('Activated', 'Academic Year', target.name)
    return store.academicYears.find((y) => refId(y) === id)
  },

  async deleteAcademicYear(id: string) {
    const ay = await this.getAcademicYearById(id)
    if (!ay) return false
    const [sems, enrolls, timetable] = await Promise.all([
      this.listSemestersRaw(),
      this.listEnrollmentsRaw(),
      this.listTimetableRaw(),
    ])
    const usedCount =
      sems.filter((s) => refId(s.academicYear) === id).length +
      enrolls.filter((e) => refId(e.academicYear) === id).length +
      timetable.filter((t) => refId(t.academicYear) === id).length
    if (usedCount > 0) {
      throw new AppValidationError(
        `Cannot delete academic year "${ay.name}": linked with existing semesters, enrollments, or timetable entries.`,
        409
      )
    }
    if (isDbConnected()) await AcademicYearModel.findByIdAndDelete(id)
    else store.academicYears = store.academicYears.filter((y) => refId(y) !== id)
    logActivity('Deleted', 'Academic Year', ay.name)
    return true
  },

  // ─── SEMESTERS ─────────────────────────────────────────────────────────────
  async listSemestersRaw() {
    if (isDbConnected()) return await SemesterModel.find().lean()
    return store.semesters
  },

  async listSemesters(filters: { academicYear?: string; program?: string; status?: string }) {
    const { academicYear = '', program = '', status = '' } = filters
    if (isDbConnected()) {
      const q: any = {}
      if (academicYear) q.academicYear = academicYear
      if (program) q.program = program
      if (status) q.status = status
      return await SemesterModel.find(q)
        .populate('academicYear', 'name startDate endDate isActive status')
        .populate('program', 'name code department')
        .sort({ semesterNumber: 1, startDate: 1 })
        .lean()
    }

    const ayMap = new Map(store.academicYears.map((y) => [refId(y), y]))
    const progMap = new Map(store.programs.map((p) => [refId(p), p]))
    return store.semesters
      .filter((s) => (!academicYear || refId(s.academicYear) === academicYear))
      .filter((s) => (!program || refId(s.program) === program))
      .filter((s) => (!status || s.status === status))
      .map((s) => ({
        ...s,
        academicYear: ayMap.get(refId(s.academicYear)) || s.academicYear,
        program: progMap.get(refId(s.program)) || s.program,
      }))
      .sort((a, b) => a.semesterNumber - b.semesterNumber)
  },

  async getSemesterById(id: string) {
    if (isDbConnected()) {
      return await SemesterModel.findById(id)
        .populate('academicYear', 'name startDate endDate isActive status')
        .populate('program', 'name code department')
        .lean()
    }
    const found = store.semesters.find((s) => refId(s) === id)
    if (!found) return null
    const ay = store.academicYears.find((y) => refId(y) === refId(found.academicYear))
    const prog = store.programs.find((p) => refId(p) === refId(found.program))
    return { ...found, academicYear: ay || found.academicYear, program: prog || found.program }
  },

  async _validateSemesterPeriod(
    data: { academicYear: string; program: string; startDate: Date; endDate: Date },
    excludeId?: string
  ) {
    const { academicYear, program, startDate, endDate } = data
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate >= endDate) {
      throw new AppValidationError('Semester end date must be strictly after start date.', 400)
    }

    const [ay, prog, existingSemesters] = await Promise.all([
      this.getAcademicYearById(academicYear),
      this.getProgramById(program),
      this.listSemestersRaw(),
    ])
    if (!ay) throw new AppValidationError('Referenced academic year does not exist.', 404)
    if (!prog) throw new AppValidationError('Referenced program does not exist.', 404)

    const ayStart = new Date(ay.startDate)
    const ayEnd = new Date(ay.endDate)
    if (startDate < ayStart || endDate > ayEnd) {
      throw new AppValidationError(
        `Semester dates must lie within Academic Year "${ay.name}" (${ayStart.toISOString().slice(0, 10)} to ${ayEnd.toISOString().slice(0, 10)}).`,
        400
      )
    }

    // Prevent overlapping academic periods within the same program
    const overlap = existingSemesters.find(
      (s) =>
        refId(s) !== excludeId &&
        refId(s.program) === program &&
        datesOverlap(startDate, endDate, s.startDate, s.endDate)
    )
    if (overlap) {
      throw new AppValidationError(
        `Academic period overlaps with existing semester "${overlap.name}" (${new Date(overlap.startDate).toISOString().slice(0, 10)} to ${new Date(overlap.endDate).toISOString().slice(0, 10)}) in the same program.`,
        409
      )
    }
  },

  async createSemester(data: any) {
    if (!data.name || !data.semesterNumber || !data.academicYear || !data.program || !data.startDate || !data.endDate) {
      throw new AppValidationError('Name, semesterNumber, academicYear, program, startDate and endDate are required.', 400)
    }
    const startDate = new Date(data.startDate)
    const endDate = new Date(data.endDate)
    const ayId = refId(data.academicYear)
    const progId = refId(data.program)

    await this._validateSemesterPeriod({ academicYear: ayId, program: progId, startDate, endDate })

    if (isDbConnected()) {
      const created = await SemesterModel.create({
        ...data,
        semesterNumber: Number(data.semesterNumber),
        academicYear: ayId,
        program: progId,
        startDate,
        endDate,
        status: data.status || 'upcoming',
      })
      logActivity('Created', 'Semester', created.name)
      return await this.getSemesterById(refId(created))
    }

    const id = genId('sem')
    const newSem = {
      _id: id,
      id,
      name: data.name.trim(),
      semesterNumber: Number(data.semesterNumber),
      academicYear: ayId,
      program: progId,
      startDate,
      endDate,
      status: data.status || 'upcoming',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.semesters.push(newSem)
    logActivity('Created', 'Semester', newSem.name)
    return await this.getSemesterById(id)
  },

  async updateSemester(id: string, data: any) {
    const existing = await this.getSemesterById(id)
    if (!existing) return null

    const ayId = data.academicYear ? refId(data.academicYear) : refId(existing.academicYear)
    const progId = data.program ? refId(data.program) : refId(existing.program)
    const startDate = data.startDate ? new Date(data.startDate) : new Date(existing.startDate)
    const endDate = data.endDate ? new Date(data.endDate) : new Date(existing.endDate)

    await this._validateSemesterPeriod({ academicYear: ayId, program: progId, startDate, endDate }, id)

    if (isDbConnected()) {
      await SemesterModel.findByIdAndUpdate(
        id,
        {
          $set: {
            ...data,
            ...(data.semesterNumber !== undefined ? { semesterNumber: Number(data.semesterNumber) } : {}),
            startDate,
            endDate,
          },
        },
        { new: true }
      )
      logActivity('Updated', 'Semester', data.name || existing.name)
      return await this.getSemesterById(id)
    }

    const idx = store.semesters.findIndex((s) => refId(s) === id)
    store.semesters[idx] = {
      ...store.semesters[idx],
      ...data,
      ...(data.semesterNumber !== undefined ? { semesterNumber: Number(data.semesterNumber) } : {}),
      startDate,
      endDate,
      updatedAt: new Date(),
    }
    logActivity('Updated', 'Semester', store.semesters[idx].name)
    return await this.getSemesterById(id)
  },

  async deleteSemester(id: string) {
    const sem = await this.getSemesterById(id)
    if (!sem) return false
    const [subs, enrolls, timetable] = await Promise.all([
      this.listSubjectsRaw(),
      this.listEnrollmentsRaw(),
      this.listTimetableRaw(),
    ])
    const deps =
      subs.filter((s) => refId(s.semester) === id).length +
      enrolls.filter((e) => refId(e.semester) === id).length +
      timetable.filter((t) => refId(t.semester) === id).length
    if (deps > 0) {
      throw new AppValidationError(`Cannot delete semester "${sem.name}": linked with active subjects, enrollments, or timetable slots.`, 409)
    }
    if (isDbConnected()) await SemesterModel.findByIdAndDelete(id)
    else store.semesters = store.semesters.filter((s) => refId(s) !== id)
    logActivity('Deleted', 'Semester', sem.name)
    return true
  },

  // ─── SUBJECTS ──────────────────────────────────────────────────────────────
  async listSubjectsRaw() {
    if (isDbConnected()) return await SubjectModel.find().lean()
    return store.subjects
  },

  async listSubjects(filters: {
    department?: string
    program?: string
    semester?: string
    subjectType?: string
    assignedFaculty?: string
    status?: string
    search?: string
  }) {
    const { department = '', program = '', semester = '', subjectType = '', assignedFaculty = '', status = '', search = '' } = filters
    if (isDbConnected()) {
      const q: any = {}
      if (department) q.department = department
      if (program) q.program = program
      if (semester) q.semester = semester
      if (subjectType) q.subjectType = subjectType
      if (assignedFaculty) q.assignedFaculty = assignedFaculty
      if (status) q.status = status
      if (search) q.$or = [{ name: new RegExp(search, 'i') }, { code: new RegExp(search, 'i') }]
      return await SubjectModel.find(q)
        .populate('department', 'name code')
        .populate('program', 'name code')
        .populate('semester', 'name semesterNumber')
        .populate('assignedFaculty', 'name email erpId department')
        .sort({ code: 1 })
        .lean()
    }

    const deptMap = new Map(store.departments.map((d) => [refId(d), { _id: refId(d), id: refId(d), name: d.name, code: d.code }]))
    const progMap = new Map(store.programs.map((p) => [refId(p), { _id: refId(p), id: refId(p), name: p.name, code: p.code }]))
    const semMap = new Map(store.semesters.map((s) => [refId(s), { _id: refId(s), id: refId(s), name: s.name, semesterNumber: s.semesterNumber }]))
    const uMap = await this._userMap()

    return store.subjects
      .filter((s) => (!department || refId(s.department) === department))
      .filter((s) => (!program || refId(s.program) === program))
      .filter((s) => (!semester || refId(s.semester) === semester))
      .filter((s) => (!subjectType || s.subjectType === subjectType))
      .filter((s) => (!assignedFaculty || refId(s.assignedFaculty) === assignedFaculty))
      .filter((s) => (!status || s.status === status))
      .filter((s) =>
        !search ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.code.toLowerCase().includes(search.toLowerCase())
      )
      .map((s) => ({
        ...s,
        department: deptMap.get(refId(s.department)) || s.department,
        program: progMap.get(refId(s.program)) || s.program,
        semester: semMap.get(refId(s.semester)) || s.semester,
        assignedFaculty: s.assignedFaculty ? uMap.get(refId(s.assignedFaculty)) || null : null,
      }))
      .sort((a, b) => a.code.localeCompare(b.code))
  },

  async getSubjectById(id: string) {
    let sub: any = null
    if (isDbConnected()) {
      sub = await SubjectModel.findById(id)
        .populate('department', 'name code')
        .populate('program', 'name code')
        .populate('semester', 'name semesterNumber')
        .populate('assignedFaculty', 'name email erpId department')
        .lean()
    } else {
      const list = await this.listSubjects({})
      sub = list.find((s) => refId(s) === id) || null
    }
    if (!sub) return null

    const [timetableEntries, enrollments] = await Promise.all([
      this.listTimetable({ subject: id }),
      this.listEnrollments({ program: refId(sub.program), semester: refId(sub.semester), status: 'active' }),
    ])

    return {
      ...sub,
      timetableEntries,
      enrolledStudents: enrollments,
    }
  },

  async createSubject(data: any) {
    if (!data.name || !data.code || !data.department || !data.program || !data.semester) {
      throw new AppValidationError('Name, code, department, program and semester are required.', 400)
    }
    const cleanCode = data.code.trim().toUpperCase()
    const payload = {
      ...data,
      code: cleanCode,
      department: refId(data.department),
      program: refId(data.program),
      semester: refId(data.semester),
      credits: Number(data.credits) || 3,
      weeklyLectureHours: Number(data.weeklyLectureHours) || 3,
      practicalHours: Number(data.practicalHours) || 0,
      assignedFaculty: data.assignedFaculty ? refId(data.assignedFaculty) : null,
      status: data.status || 'active',
    }

    if (isDbConnected()) {
      const dup = await SubjectModel.findOne({ code: cleanCode })
      if (dup) throw new AppValidationError(`Subject code "${cleanCode}" already exists.`, 409)
      const created = await SubjectModel.create(payload)
      logActivity('Created', 'Subject', `${created.code} ${created.name}`)
      return await SubjectModel.findById(created._id)
        .populate('department', 'name code')
        .populate('program', 'name code')
        .populate('semester', 'name semesterNumber')
        .populate('assignedFaculty', 'name email erpId')
        .lean()
    }

    const dup = store.subjects.find((s) => s.code.toUpperCase() === cleanCode)
    if (dup) throw new AppValidationError(`Subject code "${cleanCode}" already exists.`, 409)
    const id = genId('sub')
    const newSub = { _id: id, id, ...payload, createdAt: new Date(), updatedAt: new Date() }
    store.subjects.push(newSub)
    logActivity('Created', 'Subject', `${newSub.code} ${newSub.name}`)
    const list = await this.listSubjects({})
    return list.find((s) => refId(s) === id)
  },

  async updateSubject(id: string, data: any) {
    const cleanUpdates: any = { ...data }
    if (cleanUpdates.code) cleanUpdates.code = cleanUpdates.code.trim().toUpperCase()
    if (cleanUpdates.credits !== undefined) cleanUpdates.credits = Number(cleanUpdates.credits)
    if (cleanUpdates.weeklyLectureHours !== undefined) cleanUpdates.weeklyLectureHours = Number(cleanUpdates.weeklyLectureHours)
    if (cleanUpdates.practicalHours !== undefined) cleanUpdates.practicalHours = Number(cleanUpdates.practicalHours)
    if (cleanUpdates.assignedFaculty === '') cleanUpdates.assignedFaculty = null

    if (isDbConnected()) {
      if (cleanUpdates.code) {
        const dup = await SubjectModel.findOne({ code: cleanUpdates.code, _id: { $ne: id } })
        if (dup) throw new AppValidationError(`Subject code "${cleanUpdates.code}" already exists.`, 409)
      }
      const updated = await SubjectModel.findByIdAndUpdate(id, { $set: cleanUpdates }, { new: true })
        .populate('department', 'name code')
        .populate('program', 'name code')
        .populate('semester', 'name semesterNumber')
        .populate('assignedFaculty', 'name email erpId')
        .lean()
      if (!updated) return null
      logActivity('Updated', 'Subject', `${updated.code} ${updated.name}`)
      return updated
    }

    const idx = store.subjects.findIndex((s) => refId(s) === id)
    if (idx === -1) return null
    if (cleanUpdates.code) {
      const dup = store.subjects.find((s) => s.code.toUpperCase() === cleanUpdates.code && refId(s) !== id)
      if (dup) throw new AppValidationError(`Subject code "${cleanUpdates.code}" already exists.`, 409)
    }
    store.subjects[idx] = { ...store.subjects[idx], ...cleanUpdates, updatedAt: new Date() }
    logActivity('Updated', 'Subject', `${store.subjects[idx].code} ${store.subjects[idx].name}`)
    const list = await this.listSubjects({})
    return list.find((s) => refId(s) === id)
  },

  async assignSubjectFaculty(id: string, facultyId: string | null) {
    if (facultyId) {
      const user = await userService.findById(facultyId)
      if (!user || (user.role !== 'faculty' && user.role !== 'employee')) {
        throw new AppValidationError('Selected user must exist and hold a Faculty role.', 400)
      }
    }
    return await this.updateSubject(id, { assignedFaculty: facultyId })
  },

  async deleteSubject(id: string) {
    const sub = await this.getSubjectById(id)
    if (!sub) return false
    const timetable = await this.listTimetableRaw()
    const used = timetable.filter((t) => refId(t.subject) === id && t.status === 'active').length
    if (used > 0) {
      throw new AppValidationError(`Cannot delete subject "${sub.code}": used in ${used} active timetable slot(s).`, 409)
    }
    if (isDbConnected()) await SubjectModel.findByIdAndDelete(id)
    else store.subjects = store.subjects.filter((s) => refId(s) !== id)
    logActivity('Deleted', 'Subject', `${sub.code} ${sub.name}`)
    return true
  },

  // ─── CLASSROOMS ────────────────────────────────────────────────────────────
  async listClassroomsRaw() {
    if (isDbConnected()) return await ClassroomModel.find().lean()
    return store.classrooms
  },

  async listClassrooms(filters: { status?: string; roomType?: string; building?: string; search?: string }) {
    const { status = '', roomType = '', building = '', search = '' } = filters
    if (isDbConnected()) {
      const q: any = {}
      if (status) q.status = status
      if (roomType) q.roomType = roomType
      if (building) q.building = new RegExp(building, 'i')
      if (search) q.$or = [{ roomNumber: new RegExp(search, 'i') }, { building: new RegExp(search, 'i') }]
      return await ClassroomModel.find(q).sort({ roomNumber: 1 }).lean()
    }
    return store.classrooms
      .filter((c) => (!status || c.status === status))
      .filter((c) => (!roomType || c.roomType === roomType))
      .filter((c) => (!building || c.building.toLowerCase().includes(building.toLowerCase())))
      .filter(
        (c) =>
          !search ||
          c.roomNumber.toLowerCase().includes(search.toLowerCase()) ||
          c.building.toLowerCase().includes(search.toLowerCase())
      )
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber))
  },

  async getClassroomById(id: string) {
    let room: any = null
    if (isDbConnected()) room = await ClassroomModel.findById(id).lean()
    else room = store.classrooms.find((c) => refId(c) === id) || null
    if (!room) return null

    const schedule = await this.listTimetable({ classroom: id })
    return { ...room, schedule }
  },

  async createClassroom(data: any) {
    if (!data.roomNumber || !data.building) {
      throw new AppValidationError('Room number and building are required.', 400)
    }
    const cleanRoom = data.roomNumber.trim().toUpperCase()
    const facilities = Array.isArray(data.facilities)
      ? data.facilities
      : typeof data.facilities === 'string'
      ? data.facilities.split(',').map((f: string) => f.trim()).filter(Boolean)
      : []

    const requestedRadius = data.geofenceRadius !== undefined && data.geofenceRadius !== '' ? Number(data.geofenceRadius) : 40
    if (Number.isNaN(requestedRadius) || requestedRadius < 5 || requestedRadius > 40) {
      throw new AppValidationError('Classroom geofence radius must be between 5 and 40 meters.', 400)
    }

    const payload = {
      roomNumber: cleanRoom,
      building: data.building.trim(),
      floor: data.floor || 'Ground Floor',
      locationName: data.locationName || `${cleanRoom} (${data.building.trim()})`,
      capacity: Number(data.capacity) || 60,
      roomType: data.roomType || 'Lecture Hall',
      facilities,
      geofenceRadius: requestedRadius,
      latitude: data.latitude !== undefined && data.latitude !== '' ? Number(data.latitude) : 30.3860,
      longitude: data.longitude !== undefined && data.longitude !== '' ? Number(data.longitude) : 77.9410,
      gpsConfigured:
        data.latitude !== undefined &&
        data.latitude !== '' &&
        data.longitude !== undefined &&
        data.longitude !== ''
          ? true
          : true,
      status: data.status || 'available',
    }

    if (isDbConnected()) {
      const dup = await ClassroomModel.findOne({ roomNumber: cleanRoom, building: payload.building })
      if (dup) throw new AppValidationError(`Classroom "${cleanRoom}" in "${payload.building}" already exists.`, 409)
      const created = await ClassroomModel.create(payload)
      logActivity('Created', 'Classroom', `${cleanRoom} (${payload.roomType})`)
      return created.toJSON()
    }

    const dup = store.classrooms.find(
      (c) => c.roomNumber.toUpperCase() === cleanRoom && c.building.toLowerCase() === payload.building.toLowerCase()
    )
    if (dup) throw new AppValidationError(`Classroom "${cleanRoom}" in "${payload.building}" already exists.`, 409)
    const id = genId('room')
    const newRoom = { _id: id, id, ...payload, createdAt: new Date(), updatedAt: new Date() }
    store.classrooms.push(newRoom)
    logActivity('Created', 'Classroom', `${cleanRoom} (${payload.roomType})`)
    return newRoom
  },

  async updateClassroom(id: string, data: any) {
    const cleanUpdates: any = { ...data }
    if (cleanUpdates.roomNumber) cleanUpdates.roomNumber = cleanUpdates.roomNumber.trim().toUpperCase()
    if (cleanUpdates.capacity !== undefined) cleanUpdates.capacity = Number(cleanUpdates.capacity)
    if (cleanUpdates.geofenceRadius !== undefined) {
      const r = Number(cleanUpdates.geofenceRadius)
      if (Number.isNaN(r) || r < 5 || r > 40) {
        throw new AppValidationError('Classroom geofence radius must be between 5 and 40 meters.', 400)
      }
      cleanUpdates.geofenceRadius = r
    }
    if (typeof cleanUpdates.facilities === 'string') {
      cleanUpdates.facilities = cleanUpdates.facilities.split(',').map((f: string) => f.trim()).filter(Boolean)
    }

    if (isDbConnected()) {
      const updated = await ClassroomModel.findByIdAndUpdate(id, { $set: cleanUpdates }, { new: true }).lean()
      if (!updated) return null
      logActivity('Updated', 'Classroom', updated.roomNumber)
      return updated
    }

    const idx = store.classrooms.findIndex((c) => refId(c) === id)
    if (idx === -1) return null
    store.classrooms[idx] = { ...store.classrooms[idx], ...cleanUpdates, updatedAt: new Date() }
    logActivity('Updated', 'Classroom', store.classrooms[idx].roomNumber)
    return store.classrooms[idx]
  },

  async deleteClassroom(id: string) {
    const room = await this.getClassroomById(id)
    if (!room) return false
    const timetable = await this.listTimetableRaw()
    const used = timetable.filter((t) => refId(t.classroom) === id && t.status === 'active').length
    if (used > 0) {
      throw new AppValidationError(`Cannot delete classroom "${room.roomNumber}": scheduled in ${used} active timetable slot(s).`, 409)
    }
    if (isDbConnected()) await ClassroomModel.findByIdAndDelete(id)
    else store.classrooms = store.classrooms.filter((c) => refId(c) !== id)
    logActivity('Deleted', 'Classroom', room.roomNumber)
    return true
  },

  // ─── ENROLLMENTS ───────────────────────────────────────────────────────────
  async listEnrollmentsRaw() {
    if (isDbConnected()) return await EnrollmentModel.find().lean()
    return store.enrollments
  },

  async listEnrollments(filters: {
    student?: string
    program?: string
    academicYear?: string
    semester?: string
    section?: string
    status?: string
    search?: string
  }) {
    const { student = '', program = '', academicYear = '', semester = '', section = '', status = '', search = '' } = filters
    let list: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (student) q.student = student
      if (program) q.program = program
      if (academicYear) q.academicYear = academicYear
      if (semester) q.semester = semester
      if (section) q.section = section.toUpperCase()
      if (status) q.status = status
      list = await EnrollmentModel.find(q)
        .populate('student', 'name email erpId department phone status')
        .populate({
          path: 'program',
          select: 'name code degreeType department',
          populate: { path: 'department', select: 'name code' },
        })
        .populate('academicYear', 'name isActive status')
        .populate('semester', 'name semesterNumber status')
        .sort({ createdAt: -1 })
        .lean()
    } else {
      const uMap = await this._userMap()
      const deptMap = new Map(store.departments.map((d) => [refId(d), { _id: refId(d), id: refId(d), name: d.name, code: d.code }]))
      const progMap = new Map(
        store.programs.map((p) => [
          refId(p),
          {
            _id: refId(p),
            id: refId(p),
            name: p.name,
            code: p.code,
            degreeType: p.degreeType,
            department: deptMap.get(refId(p.department)) || p.department,
          },
        ])
      )
      const ayMap = new Map(store.academicYears.map((y) => [refId(y), { _id: refId(y), id: refId(y), name: y.name, isActive: y.isActive, status: y.status }]))
      const semMap = new Map(store.semesters.map((s) => [refId(s), { _id: refId(s), id: refId(s), name: s.name, semesterNumber: s.semesterNumber, status: s.status }]))

      list = store.enrollments
        .filter((e) => (!student || refId(e.student) === student))
        .filter((e) => (!program || refId(e.program) === program))
        .filter((e) => (!academicYear || refId(e.academicYear) === academicYear))
        .filter((e) => (!semester || refId(e.semester) === semester))
        .filter((e) => (!section || e.section.toUpperCase() === section.toUpperCase()))
        .filter((e) => (!status || e.status === status))
        .map((e) => ({
          ...e,
          student: uMap.get(refId(e.student)) || null,
          program: progMap.get(refId(e.program)) || e.program,
          academicYear: ayMap.get(refId(e.academicYear)) || e.academicYear,
          semester: semMap.get(refId(e.semester)) || e.semester,
        }))
    }

    if (search) {
      const q = search.toLowerCase()
      list = list.filter(
        (e) =>
          e.student?.name?.toLowerCase().includes(q) ||
          e.student?.erpId?.toLowerCase().includes(q) ||
          e.student?.email?.toLowerCase().includes(q) ||
          e.section?.toLowerCase().includes(q)
      )
    }
    return list
  },

  async createEnrollment(data: any) {
    const { student, program, academicYear, semester, section, enrollmentDate } = data
    if (!student || !program || !academicYear || !semester || !section) {
      throw new AppValidationError('Student, program, academicYear, semester and section are required.', 400)
    }

    const stuId = refId(student)
    const progId = refId(program)
    const ayId = refId(academicYear)
    const semId = refId(semester)
    const cleanSection = section.trim().toUpperCase()

    const [stuUser, prog, ay, sem, existing] = await Promise.all([
      userService.findById(stuId),
      this.getProgramById(progId),
      this.getAcademicYearById(ayId),
      this.getSemesterById(semId),
      this.listEnrollmentsRaw(),
    ])

    if (!stuUser) throw new AppValidationError('Referenced student user does not exist.', 404)
    if (stuUser.role !== 'student') {
      throw new AppValidationError('Only users with Student role can be enrolled in academic programs.', 400)
    }
    if (!prog) throw new AppValidationError('Referenced program does not exist.', 404)
    if (!ay) throw new AppValidationError('Referenced academic year does not exist.', 404)
    if (!sem) throw new AppValidationError('Referenced semester does not exist.', 404)
    if (refId(sem.program) !== progId || refId(sem.academicYear) !== ayId) {
      throw new AppValidationError('Semester must belong to the specified Program and Academic Year.', 400)
    }

    const dup = existing.find(
      (e) => refId(e.student) === stuId && refId(e.program) === progId && refId(e.semester) === semId
    )
    if (dup) {
      throw new AppValidationError('This student already has an enrollment record for this program and semester.', 409)
    }

    if (isDbConnected()) {
      const created = await EnrollmentModel.create({
        student: stuId,
        program: progId,
        academicYear: ayId,
        semester: semId,
        section: cleanSection,
        enrollmentDate: enrollmentDate ? new Date(enrollmentDate) : new Date(),
        status: data.status || 'active',
        transferHistory: [],
      })
      logActivity('Enrolled', 'Student', `${stuUser.name} → ${prog.code} (${cleanSection})`)
      const populated = await this.listEnrollments({ student: stuId })
      return populated.find((e) => refId(e) === refId(created))
    }

    const id = genId('enr')
    const newEnr = {
      _id: id,
      id,
      student: stuId,
      program: progId,
      academicYear: ayId,
      semester: semId,
      section: cleanSection,
      enrollmentDate: enrollmentDate ? new Date(enrollmentDate) : new Date(),
      status: data.status || 'active',
      transferHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.enrollments.push(newEnr)
    logActivity('Enrolled', 'Student', `${stuUser.name} → ${prog.code} (${cleanSection})`)
    const list = await this.listEnrollments({})
    return list.find((e) => refId(e) === id)
  },

  async transferEnrollmentSection(id: string, newSection: string, reason = '') {
    const cleanTarget = (newSection || '').trim().toUpperCase()
    if (!cleanTarget) throw new AppValidationError('Target section is required.', 400)

    let current: any = null
    if (isDbConnected()) current = await EnrollmentModel.findById(id).lean()
    else current = store.enrollments.find((e) => refId(e) === id) || null

    if (!current) return null
    if (current.status !== 'active') {
      throw new AppValidationError('Only active student enrollments can be transferred between sections.', 400)
    }
    if (current.section.toUpperCase() === cleanTarget) {
      throw new AppValidationError(`Student is already assigned to section "${cleanTarget}".`, 400)
    }

    const record = {
      fromSection: current.section,
      toSection: cleanTarget,
      reason: reason.trim(),
      transferredAt: new Date(),
    }

    if (isDbConnected()) {
      await EnrollmentModel.findByIdAndUpdate(
        id,
        {
          $set: { section: cleanTarget },
          $push: { transferHistory: record },
        },
        { new: true }
      )
    } else {
      const idx = store.enrollments.findIndex((e) => refId(e) === id)
      store.enrollments[idx] = {
        ...store.enrollments[idx],
        section: cleanTarget,
        transferHistory: [...(store.enrollments[idx].transferHistory || []), record],
        updatedAt: new Date(),
      }
    }

    logActivity('Section Transfer', 'Enrollment', `${record.fromSection} → ${record.toSection}`)
    const all = await this.listEnrollments({})
    return all.find((e) => refId(e) === id)
  },

  async updateEnrollment(id: string, data: any) {
    const updates: any = {}
    if (data.section) updates.section = data.section.trim().toUpperCase()
    if (data.status) updates.status = data.status
    if (data.semester) updates.semester = refId(data.semester)
    if (data.academicYear) updates.academicYear = refId(data.academicYear)

    if (isDbConnected()) {
      const updated = await EnrollmentModel.findByIdAndUpdate(id, { $set: updates }, { new: true })
      if (!updated) return null
    } else {
      const idx = store.enrollments.findIndex((e) => refId(e) === id)
      if (idx === -1) return null
      store.enrollments[idx] = { ...store.enrollments[idx], ...updates, updatedAt: new Date() }
    }
    const all = await this.listEnrollments({})
    return all.find((e) => refId(e) === id)
  },

  async deleteEnrollment(id: string) {
    if (isDbConnected()) {
      const res = await EnrollmentModel.findByIdAndDelete(id)
      return !!res
    }
    const prev = store.enrollments.length
    store.enrollments = store.enrollments.filter((e) => refId(e) !== id)
    return store.enrollments.length < prev
  },

  // ─── FACULTY DIRECTORY & WORKLOAD ──────────────────────────────────────────
  async listFacultyDirectory(departmentFilter = '') {
    const [users, subjects, timetable] = await Promise.all([
      userService.getAllUsersRaw(),
      this.listSubjects({}),
      this.listTimetable({ status: 'active' }),
    ])

    let faculty = users.filter((u) => u.role === 'faculty' || u.role === 'employee')
    if (departmentFilter) {
      faculty = faculty.filter((f) => f.department?.toLowerCase() === departmentFilter.toLowerCase())
    }

    return faculty.map((f) => {
      const fid = refId(f)
      const assignedSubjects = subjects.filter((s) => refId(s.assignedFaculty) === fid)
      const weeklySlots = timetable.filter((t) => refId(t.faculty) === fid)
      const weeklyScheduledHours = weeklySlots.reduce((sum, s) => {
        const [sh, sm] = s.startTime.split(':').map(Number)
        const [eh, em] = s.endTime.split(':').map(Number)
        return sum + ((eh * 60 + em) - (sh * 60 + sm)) / 60
      }, 0)

      return {
        ...f,
        _id: fid,
        assignedSubjectsCount: assignedSubjects.length,
        assignedSubjects,
        weeklyClassesCount: weeklySlots.length,
        weeklyScheduledHours: Number(weeklyScheduledHours.toFixed(1)),
      }
    })
  },

  async getFacultyDetail(facultyId: string) {
    const dir = await this.listFacultyDirectory()
    const member = dir.find((f) => refId(f) === facultyId)
    if (!member) return null
    const timetable = await this.listTimetable({ faculty: facultyId, status: 'active' })
    return {
      ...member,
      timetable,
    }
  },

  // ─── TIMETABLE & CONFLICT DETECTION ────────────────────────────────────────
  async listTimetableRaw() {
    if (isDbConnected()) return await TimetableEntryModel.find().lean()
    return store.timetable
  },

  async listTimetable(filters: {
    academicYear?: string
    program?: string
    semester?: string
    section?: string
    subject?: string
    faculty?: string
    classroom?: string
    weekday?: string
    status?: string
  }) {
    const {
      academicYear = '',
      program = '',
      semester = '',
      section = '',
      subject = '',
      faculty = '',
      classroom = '',
      weekday = '',
      status = '',
    } = filters

    let list: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (academicYear) q.academicYear = academicYear
      if (program) q.program = program
      if (semester) q.semester = semester
      if (section) q.section = section.toUpperCase()
      if (subject) q.subject = subject
      if (faculty) q.faculty = faculty
      if (classroom) q.classroom = classroom
      if (weekday) q.weekday = weekday
      if (status) q.status = status

      list = await TimetableEntryModel.find(q)
        .populate('academicYear', 'name isActive status')
        .populate('program', 'name code')
        .populate('semester', 'name semesterNumber status')
        .populate('subject', 'name code subjectType credits')
        .populate('faculty', 'name email erpId department')
        .populate('classroom', 'roomNumber building floor roomType capacity')
        .lean()
    } else {
      const uMap = await this._userMap()
      const ayMap = new Map(store.academicYears.map((y) => [refId(y), { _id: refId(y), id: refId(y), name: y.name, isActive: y.isActive, status: y.status }]))
      const progMap = new Map(store.programs.map((p) => [refId(p), { _id: refId(p), id: refId(p), name: p.name, code: p.code }]))
      const semMap = new Map(store.semesters.map((s) => [refId(s), { _id: refId(s), id: refId(s), name: s.name, semesterNumber: s.semesterNumber, status: s.status }]))
      const subMap = new Map(store.subjects.map((s) => [refId(s), { _id: refId(s), id: refId(s), name: s.name, code: s.code, subjectType: s.subjectType, credits: s.credits }]))
      const roomMap = new Map(store.classrooms.map((c) => [refId(c), { _id: refId(c), id: refId(c), roomNumber: c.roomNumber, building: c.building, floor: c.floor, roomType: c.roomType, capacity: c.capacity }]))

      list = store.timetable
        .filter((t) => (!academicYear || refId(t.academicYear) === academicYear))
        .filter((t) => (!program || refId(t.program) === program))
        .filter((t) => (!semester || refId(t.semester) === semester))
        .filter((t) => (!section || t.section.toUpperCase() === section.toUpperCase()))
        .filter((t) => (!subject || refId(t.subject) === subject))
        .filter((t) => (!faculty || refId(t.faculty) === faculty))
        .filter((t) => (!classroom || refId(t.classroom) === classroom))
        .filter((t) => (!weekday || t.weekday === weekday))
        .filter((t) => (!status || t.status === status))
        .map((t) => ({
          ...t,
          academicYear: ayMap.get(refId(t.academicYear)) || t.academicYear,
          program: progMap.get(refId(t.program)) || t.program,
          semester: semMap.get(refId(t.semester)) || t.semester,
          subject: subMap.get(refId(t.subject)) || t.subject,
          faculty: uMap.get(refId(t.faculty)) || t.faculty,
          classroom: roomMap.get(refId(t.classroom)) || t.classroom,
        }))
    }

    return list.sort((a, b) => {
      const dayDiff = (WEEKDAY_ORDER[a.weekday] || 9) - (WEEKDAY_ORDER[b.weekday] || 9)
      if (dayDiff !== 0) return dayDiff
      return a.startTime.localeCompare(b.startTime)
    })
  },

  async getMyTimetable(userId: string, role: string) {
    if (role === 'faculty' || role === 'employee') {
      return await this.listTimetable({ faculty: userId, status: 'active' })
    }
    if (role === 'student') {
      if (isDbConnected()) {
        const activeEnr: any = await EnrollmentModel.findOne({ student: userId, status: 'active' })
          .select('academicYear program semester section')
          .sort({ createdAt: -1 })
          .lean()
        if (!activeEnr) return []
        return await this.listTimetable({
          academicYear: refId(activeEnr.academicYear),
          program: refId(activeEnr.program),
          semester: refId(activeEnr.semester),
          section: activeEnr.section,
          status: 'active',
        })
      }
      const myEnrollments = await this.listEnrollments({ student: userId, status: 'active' })
      if (myEnrollments.length === 0) return []
      const active = myEnrollments[0]
      return await this.listTimetable({
        academicYear: refId(active.academicYear),
        program: refId(active.program),
        semester: refId(active.semester),
        section: active.section,
        status: 'active',
      })
    }
    return await this.listTimetable({ status: 'active' })
  },

  async checkTimetableConflicts(params: {
    academicYear: string
    program: string
    semester: string
    section: string
    subject: string
    faculty: string
    classroom: string
    weekday: string
    startTime: string
    endTime: string
    excludeEntryId?: string
  }) {
    const {
      academicYear,
      program,
      semester,
      section,
      subject,
      faculty,
      classroom,
      weekday,
      startTime,
      endTime,
      excludeEntryId,
    } = params

    if (!isValidTimeFormat(startTime) || !isValidTimeFormat(endTime)) {
      throw new AppValidationError('Time must be in valid 24h HH:MM format (e.g. 09:00).', 400)
    }
    if (startTime >= endTime) {
      throw new AppValidationError('End time must be strictly after start time.', 400)
    }

    // Validate academic period & linked references
    const [ay, prog, sem, sub, fac, room] = await Promise.all([
      this.getAcademicYearById(academicYear),
      this.getProgramById(program),
      this.getSemesterById(semester),
      this.getSubjectById(subject),
      userService.findById(faculty),
      this.getClassroomById(classroom),
    ])

    if (!ay) throw new AppValidationError('Referenced Academic Year does not exist.', 404)
    if (!prog) throw new AppValidationError('Referenced Program does not exist.', 404)
    if (!sem) throw new AppValidationError('Referenced Semester does not exist.', 404)
    if (refId(sem.academicYear) !== academicYear || refId(sem.program) !== program) {
      throw new AppValidationError('Semester does not belong to the selected Program and Academic Year.', 400)
    }
    if (ay.status === 'completed' || sem.status === 'completed') {
      throw new AppValidationError(
        'Cannot schedule classes outside an active or upcoming academic period (selected Academic Year or Semester is completed).',
        400
      )
    }

    if (!sub) throw new AppValidationError('Referenced Subject does not exist.', 404)
    if (!fac || (fac.role !== 'faculty' && fac.role !== 'employee')) {
      throw new AppValidationError('Referenced Faculty member does not exist or lacks Faculty role.', 400)
    }
    if (!room) throw new AppValidationError('Referenced Classroom does not exist.', 404)
    if (room.status === 'maintenance') {
      throw new AppValidationError(`Classroom "${room.roomNumber}" is currently under maintenance.`, 400)
    }

    const sameDayEntries = await this.listTimetable({
      academicYear,
      weekday,
      status: 'active',
    })

    const conflicts: any[] = []
    for (const entry of sameDayEntries) {
      if (excludeEntryId && refId(entry) === excludeEntryId) continue
      if (!timesOverlap(startTime, endTime, entry.startTime, entry.endTime)) continue

      if (refId(entry.classroom) === classroom) {
        conflicts.push({
          conflictType: 'classroom',
          conflictWith: entry,
          message: `Classroom ${room.roomNumber} is already booked from ${entry.startTime}–${entry.endTime} on ${weekday} (${entry.subject?.code || 'Scheduled Class'}).`,
        })
      }
      if (refId(entry.faculty) === faculty) {
        conflicts.push({
          conflictType: 'faculty',
          conflictWith: entry,
          message: `${fac.name} already has a lecture from ${entry.startTime}–${entry.endTime} on ${weekday} in Room ${entry.classroom?.roomNumber || ''}.`,
        })
      }
      if (
        refId(entry.program) === program &&
        refId(entry.semester) === semester &&
        entry.section.toUpperCase() === section.trim().toUpperCase()
      ) {
        conflicts.push({
          conflictType: 'section',
          conflictWith: entry,
          message: `Section ${section.toUpperCase()} already has a scheduled class from ${entry.startTime}–${entry.endTime} on ${weekday} (${entry.subject?.code || ''}).`,
        })
      }
    }

    if (conflicts.length > 0) {
      return {
        hasConflict: true,
        conflictType: conflicts[0].conflictType,
        conflictWith: conflicts[0].conflictWith,
        message: conflicts[0].message,
        conflicts,
      }
    }

    return { hasConflict: false, conflicts: [] }
  },

  async createTimetableEntry(data: any) {
    const required = ['academicYear', 'program', 'semester', 'section', 'subject', 'faculty', 'classroom', 'weekday', 'startTime', 'endTime']
    for (const field of required) {
      if (!data[field]) {
        throw new AppValidationError(`Field "${field}" is required for timetable entry.`, 400)
      }
    }

    const params = {
      academicYear: refId(data.academicYear),
      program: refId(data.program),
      semester: refId(data.semester),
      section: data.section.trim().toUpperCase(),
      subject: refId(data.subject),
      faculty: refId(data.faculty),
      classroom: refId(data.classroom),
      weekday: data.weekday,
      startTime: data.startTime.trim(),
      endTime: data.endTime.trim(),
    }

    const conflict = await this.checkTimetableConflicts(params)
    if (conflict.hasConflict) {
      throw new AppValidationError(conflict.message || 'Timetable conflict detected.', 409, conflict)
    }

    if (isDbConnected()) {
      const created = await TimetableEntryModel.create({ ...params, status: data.status || 'active' })
      logActivity('Scheduled', 'Timetable', `${params.weekday} ${params.startTime}-${params.endTime} (${params.section})`)
      const all = await this.listTimetable({})
      const hydrated = all.find((t) => refId(t) === refId(created))
      fireTimetableEvent({
        type: 'TIMETABLE_CREATED',
        entryId: refId(created),
        facultyId: params.faculty,
        programId: params.program,
        semesterId: params.semester,
        section: params.section,
        weekday: params.weekday,
        startTime: params.startTime,
        endTime: params.endTime,
        subjectCode: hydrated?.subject?.code,
        roomNumber: hydrated?.classroom?.roomNumber,
      })
      return hydrated
    }

    const id = genId('tt')
    const newEntry = {
      _id: id,
      id,
      ...params,
      status: data.status || 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    store.timetable.push(newEntry)
    logActivity('Scheduled', 'Timetable', `${params.weekday} ${params.startTime}-${params.endTime} (${params.section})`)
    const all = await this.listTimetable({})
    const hydrated = all.find((t) => refId(t) === id)
    fireTimetableEvent({
      type: 'TIMETABLE_CREATED',
      entryId: id,
      facultyId: params.faculty,
      programId: params.program,
      semesterId: params.semester,
      section: params.section,
      weekday: params.weekday,
      startTime: params.startTime,
      endTime: params.endTime,
      subjectCode: hydrated?.subject?.code,
      roomNumber: hydrated?.classroom?.roomNumber,
    })
    return hydrated
  },

  async updateTimetableEntry(id: string, data: any) {
    const existingList = await this.listTimetable({})
    const current = existingList.find((t) => refId(t) === id)
    if (!current) return null

    const params = {
      academicYear: refId(data.academicYear || current.academicYear),
      program: refId(data.program || current.program),
      semester: refId(data.semester || current.semester),
      section: (data.section || current.section).trim().toUpperCase(),
      subject: refId(data.subject || current.subject),
      faculty: refId(data.faculty || current.faculty),
      classroom: refId(data.classroom || current.classroom),
      weekday: data.weekday || current.weekday,
      startTime: (data.startTime || current.startTime).trim(),
      endTime: (data.endTime || current.endTime).trim(),
      excludeEntryId: id,
    }

    const nextStatus = data.status || current.status
    if (nextStatus === 'active') {
      const conflict = await this.checkTimetableConflicts(params)
      if (conflict.hasConflict) {
        throw new AppValidationError(conflict.message || 'Timetable conflict detected.', 409, conflict)
      }
    }

    if (isDbConnected()) {
      await TimetableEntryModel.findByIdAndUpdate(
        id,
        {
          $set: {
            academicYear: params.academicYear,
            program: params.program,
            semester: params.semester,
            section: params.section,
            subject: params.subject,
            faculty: params.faculty,
            classroom: params.classroom,
            weekday: params.weekday,
            startTime: params.startTime,
            endTime: params.endTime,
            status: nextStatus,
          },
        },
        { new: true }
      )
    } else {
      const idx = store.timetable.findIndex((t) => refId(t) === id)
      store.timetable[idx] = {
        ...store.timetable[idx],
        academicYear: params.academicYear,
        program: params.program,
        semester: params.semester,
        section: params.section,
        subject: params.subject,
        faculty: params.faculty,
        classroom: params.classroom,
        weekday: params.weekday,
        startTime: params.startTime,
        endTime: params.endTime,
        status: nextStatus,
        updatedAt: new Date(),
      }
    }

    logActivity('Updated', 'Timetable', `${params.weekday} ${params.startTime}-${params.endTime}`)
    const refreshed = await this.listTimetable({})
    const hydrated = refreshed.find((t) => refId(t) === id)
    fireTimetableEvent({
      type: 'TIMETABLE_UPDATED',
      entryId: id,
      status: nextStatus,
      facultyId: params.faculty,
      programId: params.program,
      semesterId: params.semester,
      section: params.section,
      weekday: params.weekday,
      startTime: params.startTime,
      endTime: params.endTime,
      subjectCode: hydrated?.subject?.code,
      roomNumber: hydrated?.classroom?.roomNumber,
    })
    return hydrated
  },

  async deleteTimetableEntry(id: string) {
    const existingList = await this.listTimetable({})
    const target = existingList.find((t) => refId(t) === id)
    if (isDbConnected()) {
      const res = await TimetableEntryModel.findByIdAndDelete(id)
      if (res) {
        logActivity('Removed', 'Timetable', id)
        if (target) {
          fireTimetableEvent({
            type: 'TIMETABLE_DELETED',
            entryId: id,
            facultyId: refId(target.faculty),
            programId: refId(target.program),
            semesterId: refId(target.semester),
            section: target.section,
            weekday: target.weekday,
            startTime: target.startTime,
            endTime: target.endTime,
            subjectCode: target.subject?.code,
          })
        }
      }
      return !!res
    }
    const prev = store.timetable.length
    store.timetable = store.timetable.filter((t) => refId(t) !== id)
    if (store.timetable.length < prev) {
      logActivity('Removed', 'Timetable', id)
      if (target) {
        fireTimetableEvent({
          type: 'TIMETABLE_DELETED',
          entryId: id,
          facultyId: refId(target.faculty),
          programId: refId(target.program),
          semesterId: refId(target.semester),
          section: target.section,
          weekday: target.weekday,
          startTime: target.startTime,
          endTime: target.endTime,
          subjectCode: target.subject?.code,
        })
      }
    }
    return store.timetable.length < prev
  },

  async scanAllConflicts() {
    const entries = await this.listTimetable({ status: 'active' })
    const detected: any[] = []
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i]
        const b = entries[j]
        if (refId(a.academicYear) !== refId(b.academicYear) || a.weekday !== b.weekday) continue
        if (!timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue

        if (refId(a.classroom) === refId(b.classroom)) {
          detected.push({
            type: 'classroom',
            severity: 'high',
            weekday: a.weekday,
            message: `Classroom ${a.classroom?.roomNumber} double-booked (${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime})`,
            entryA: a,
            entryB: b,
          })
        }
        if (refId(a.faculty) === refId(b.faculty)) {
          detected.push({
            type: 'faculty',
            severity: 'high',
            weekday: a.weekday,
            message: `Faculty ${a.faculty?.name} double-booked (${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime})`,
            entryA: a,
            entryB: b,
          })
        }
        if (
          refId(a.program) === refId(b.program) &&
          refId(a.semester) === refId(b.semester) &&
          a.section === b.section
        ) {
          detected.push({
            type: 'section',
            severity: 'high',
            weekday: a.weekday,
            message: `Section ${a.section} overlap (${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime})`,
            entryA: a,
            entryB: b,
          })
        }
      }
    }
    return {
      totalCheckedEntries: entries.length,
      conflictsCount: detected.length,
      conflicts: detected,
    }
  },
}

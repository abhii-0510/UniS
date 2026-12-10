import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import { BackupRecordModel, BackupScope } from '../../models/BackupRecord.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { userService } from '../../services/userService'
import { AcademicYearModel } from '../../models/AcademicYear.model'
import { SemesterModel } from '../../models/Semester.model'
import { DepartmentModel } from '../../models/Department.model'
import { ProgramModel } from '../../models/Program.model'
import { SubjectModel } from '../../models/Subject.model'
import { ClassroomModel } from '../../models/Classroom.model'
import { EnrollmentModel } from '../../models/Enrollment.model'
import { TimetableEntryModel } from '../../models/TimetableEntry.model'
import { systemConfigService } from './systemConfig.service'
import { auditService } from '../audit/audit.service'
import { clearReportCache } from '../reporting/reporting.store'

const BACKUP_DIR = path.resolve(process.cwd(), 'backups')

export const backupStore = {
  records: [] as any[],
  snapshots: new Map<string, string>(),
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true })
  }
}

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

export const backupService = {
  getBackupDir() {
    return BACKUP_DIR
  },

  getStorageStats() {
    ensureBackupDir()
    try {
      const files = fs.readdirSync(BACKUP_DIR)
      let totalBytes = 0
      for (const f of files) {
        const st = fs.statSync(path.join(BACKUP_DIR, f))
        if (st.isFile()) totalBytes += st.size
      }
      return {
        backupFilesCount: files.length,
        totalBytes,
        totalMb: Number((totalBytes / (1024 * 1024)).toFixed(3)),
      }
    } catch (_e) {
      return { backupFilesCount: 0, totalBytes: 0, totalMb: 0 }
    }
  },

  async _collectSnapshot(scope: BackupScope) {
    const [depts, progs, years, sems, subs, rooms, enrs, tt, users, config] = await Promise.all([
      academicService.listDepartments({}),
      academicService.listPrograms({}),
      academicService.listAcademicYears(),
      academicService.listSemesters({}),
      academicService.listSubjects({}),
      academicService.listClassrooms({}),
      academicService.listEnrollments({}),
      academicService.listTimetable({}),
      userService.getAllUsersRaw(), // Strips passwordHash
      systemConfigService.getConfig(),
    ])

    const sessions = isDbConnected()
      ? await (await import('../../models/AttendanceSession.model')).AttendanceSessionModel.find().lean()
      : [...attendanceEngine.memStore.sessions]
    const records = isDbConnected()
      ? await (await import('../../models/AttendanceRecord.model')).AttendanceRecordModel.find().lean()
      : [...attendanceEngine.memStore.records]

    const payload: any = {
      schemaVersion: 'unis-backup-v6.0',
      scope,
      createdAt: new Date().toISOString(),
      universityName: config.universityName,
      collections: {
        departments: depts,
        programs: progs,
        academicYears: years,
        semesters: sems,
        subjects: subs,
        classrooms: rooms,
        enrollments: enrs,
        timetable: tt,
      },
    }

    if (scope === 'full') {
      payload.collections.usersSanitized = users.map(({ passwordHash: _p, ...u }: any) => u)
      payload.collections.attendanceSessions = sessions
      payload.collections.attendanceRecords = records
      payload.collections.systemConfiguration = config
    } else if (scope === 'attendance_audit') {
      payload.collections.attendanceSessions = sessions
      payload.collections.attendanceRecords = records
    }

    const counts: Record<string, number> = {}
    for (const [k, v] of Object.entries(payload.collections)) {
      counts[k] = Array.isArray(v) ? v.length : 1
    }

    return { payload, counts }
  },

  async createBackup(
    params: { scope?: BackupScope; note?: string },
    actor: { userId: string; role: string; name?: string },
    ipAddress?: string | null
  ) {
    ensureBackupDir()
    const scope: BackupScope = params.scope || 'full'
    const { payload, counts } = await this._collectSnapshot(scope)
    const serialized = JSON.stringify(payload, null, 2)
    const checksumSha256 = sha256Text(serialized)
    const sizeBytes = Buffer.byteLength(serialized, 'utf8')
    const backupCode = `BKP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${uuidv4().slice(0, 6).toUpperCase()}`
    const filePath = path.join(BACKUP_DIR, `${backupCode}.json`)

    fs.writeFileSync(filePath, serialized, 'utf8')
    backupStore.snapshots.set(backupCode, serialized)

    const doc = {
      _id: backupCode,
      id: backupCode,
      backupCode,
      createdBy: actor.userId,
      scope,
      status: 'completed' as const,
      checksumSha256,
      sizeBytes,
      collectionCounts: counts,
      filePath,
      note: String(params.note || '').slice(0, 240),
      verifiedAt: null,
      restoredAt: null,
      restoredBy: null,
      createdAt: new Date(),
    }

    let saved: any = doc
    if (isDbConnected()) {
      const { _id: _omitId, id: _omitStrId, ...dbDoc } = doc
      const created = await BackupRecordModel.create(dbDoc)
      saved = created.toJSON()
      saved.id = saved.backupCode
    } else {
      backupStore.records.unshift(doc)
    }

    // Enforce retention limit cleanly
    const cfg = await systemConfigService.getConfig()
    const maxRetain = Math.max(3, cfg.backupRetentionCount || 14)
    if (!isDbConnected() && backupStore.records.length > maxRetain) {
      const removed = backupStore.records.splice(maxRetain)
      for (const r of removed) {
        backupStore.snapshots.delete(r.backupCode)
        if (r.filePath && fs.existsSync(r.filePath)) {
          try {
            fs.unlinkSync(r.filePath)
          } catch (_e) {}
        }
      }
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'BACKUP_CREATED',
      targetEntity: 'BackupRecord',
      targetId: backupCode,
      ipAddress,
      afterValue: { backupCode, scope, sizeBytes, checksumSha256 },
      outcome: 'success',
      reason: doc.note || `Created ${scope} database snapshot`,
    })

    const { filePath: _fp, ...safeOut } = saved
    return safeOut
  },

  async listBackups() {
    const raw = isDbConnected()
      ? await BackupRecordModel.find().sort({ createdAt: -1 }).limit(50).lean()
      : [...backupStore.records]
    return raw.map(({ filePath: _fp, ...b }: any) => ({ ...b, id: b.backupCode || refId(b) }))
  },

  async _findBackupRecord(idOrCode: string) {
    if (isDbConnected()) {
      return await BackupRecordModel.findOne({
        $or: [{ backupCode: idOrCode }, ...(idOrCode.length === 24 ? [{ _id: idOrCode }] : [])],
      })
    }
    return backupStore.records.find((b) => b.backupCode === idOrCode || b._id === idOrCode) || null
  },

  async _readBackupContent(rec: any): Promise<string> {
    if (rec.filePath && fs.existsSync(rec.filePath)) {
      return fs.readFileSync(rec.filePath, 'utf8')
    }
    const mem = backupStore.snapshots.get(rec.backupCode)
    if (mem) return mem
    throw new AppValidationError('Backup snapshot payload file is missing from storage.', 404)
  },

  async verifyBackup(idOrCode: string, actor: { userId: string; role: string; name?: string }) {
    const rec = await this._findBackupRecord(idOrCode)
    if (!rec) throw new AppValidationError('Backup record not found.', 404)

    const raw = await this._readBackupContent(rec)
    const computedChecksum = sha256Text(raw)
    const valid = computedChecksum === rec.checksumSha256
    let parsedOk = false
    try {
      const parsed = JSON.parse(raw)
      parsedOk = Boolean(parsed?.collections)
    } catch (_e) {
      parsedOk = false
    }

    const verified = valid && parsedOk
    const now = new Date()

    if (isDbConnected()) {
      rec.status = verified ? 'verified' : 'failed'
      if (verified) rec.verifiedAt = now
      await rec.save()
    } else {
      rec.status = verified ? 'verified' : 'failed'
      if (verified) rec.verifiedAt = now
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'BACKUP_VERIFIED',
      targetEntity: 'BackupRecord',
      targetId: rec.backupCode,
      afterValue: { verified, computedChecksum },
      outcome: verified ? 'success' : 'failure',
      reason: verified ? 'SHA-256 checksum & JSON structure verified' : 'Checksum mismatch or corrupt snapshot',
    })

    if (!verified) {
      throw new AppValidationError('Backup integrity verification FAILED: checksum mismatch or corrupted snapshot.', 422)
    }

    return {
      backupCode: rec.backupCode,
      verified: true,
      checksumSha256: rec.checksumSha256,
      verifiedAt: now.toISOString(),
    }
  },

  async restoreBackup(
    idOrCode: string,
    params: { confirmRestore?: boolean; confirmationPhrase?: string },
    actor: { userId: string; role: string; name?: string },
    ipAddress?: string | null
  ) {
    if (params.confirmRestore !== true || params.confirmationPhrase !== 'RESTORE_UNIS_BACKUP') {
      throw new AppValidationError(
        'Explicit confirmation (confirmRestore: true and confirmationPhrase: "RESTORE_UNIS_BACKUP") is required to execute restoration.',
        400
      )
    }

    const rec = await this._findBackupRecord(idOrCode)
    if (!rec) throw new AppValidationError('Backup record not found.', 404)

    // Always verify checksum before touching live data
    const raw = await this._readBackupContent(rec)
    const computedChecksum = sha256Text(raw)
    if (computedChecksum !== rec.checksumSha256) {
      throw new AppValidationError('Aborted restore: backup SHA-256 verification failed.', 422)
    }

    const snapshot = JSON.parse(raw)
    const cols = snapshot.collections || {}

    if (isDbConnected()) {
      // Idempotent upsert restoration preserving active session integrity
      const upsertDocs = async (Model: any, docs: any[]) => {
        if (!Array.isArray(docs)) return
        for (const d of docs) {
          const id = refId(d)
          if (!id) continue
          const copy = { ...d }
          delete copy.__v
          await Model.findByIdAndUpdate(id, { $set: copy }, { upsert: true }).catch(() => {})
        }
      }
      await upsertDocs(DepartmentModel, cols.departments)
      await upsertDocs(ProgramModel, cols.programs)
      await upsertDocs(AcademicYearModel, cols.academicYears)
      await upsertDocs(SemesterModel, cols.semesters)
      await upsertDocs(SubjectModel, cols.subjects)
      await upsertDocs(ClassroomModel, cols.classrooms)
      await upsertDocs(EnrollmentModel, cols.enrollments)
      await upsertDocs(TimetableEntryModel, cols.timetable)
    } else {
      // Memory store safe restoration
      if (Array.isArray(cols.departments)) {
        academicService.store.departments.splice(0, academicService.store.departments.length, ...cols.departments)
      }
      if (Array.isArray(cols.programs)) {
        academicService.store.programs.splice(0, academicService.store.programs.length, ...cols.programs)
      }
      if (Array.isArray(cols.academicYears)) {
        academicService.store.academicYears.splice(0, academicService.store.academicYears.length, ...cols.academicYears)
      }
      if (Array.isArray(cols.semesters)) {
        academicService.store.semesters.splice(0, academicService.store.semesters.length, ...cols.semesters)
      }
      if (Array.isArray(cols.subjects)) {
        academicService.store.subjects.splice(0, academicService.store.subjects.length, ...cols.subjects)
      }
      if (Array.isArray(cols.classrooms)) {
        academicService.store.classrooms.splice(0, academicService.store.classrooms.length, ...cols.classrooms)
      }
      if (Array.isArray(cols.enrollments)) {
        academicService.store.enrollments.splice(0, academicService.store.enrollments.length, ...cols.enrollments)
      }
      if (Array.isArray(cols.timetable)) {
        academicService.store.timetable.splice(0, academicService.store.timetable.length, ...cols.timetable)
      }
      if (Array.isArray(cols.attendanceSessions)) {
        attendanceEngine.memStore.sessions.splice(0, attendanceEngine.memStore.sessions.length, ...cols.attendanceSessions)
      }
      if (Array.isArray(cols.attendanceRecords)) {
        attendanceEngine.memStore.records.splice(0, attendanceEngine.memStore.records.length, ...cols.attendanceRecords)
      }
    }

    clearReportCache()
    const now = new Date()
    if (isDbConnected()) {
      rec.status = 'restored'
      rec.restoredAt = now
      rec.restoredBy = actor.userId
      await rec.save()
    } else {
      rec.status = 'restored'
      rec.restoredAt = now
      rec.restoredBy = actor.userId
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'BACKUP_RESTORED',
      targetEntity: 'BackupRecord',
      targetId: rec.backupCode,
      ipAddress,
      afterValue: { backupCode: rec.backupCode, restoredAt: now.toISOString(), collectionCounts: rec.collectionCounts },
      outcome: 'success',
      reason: 'Confirmed manual backup restoration executed safely',
    })

    return {
      restored: true,
      backupCode: rec.backupCode,
      restoredAt: now.toISOString(),
      collectionCounts: rec.collectionCounts,
    }
  },

  async runConsistencyCheck() {
    const [depts, progs, sems, subs, rooms, enrs, tt, users] = await Promise.all([
      academicService.listDepartments({}),
      academicService.listPrograms({}),
      academicService.listSemesters({}),
      academicService.listSubjects({}),
      academicService.listClassrooms({}),
      academicService.listEnrollments({}),
      academicService.listTimetable({}),
      userService.getAllUsersRaw(),
    ])

    const deptSet = new Set(depts.map((d: any) => refId(d)))
    const progSet = new Set(progs.map((p: any) => refId(p)))
    const semSet = new Set(sems.map((s: any) => refId(s)))
    const subSet = new Set(subs.map((s: any) => refId(s)))
    const roomSet = new Set(rooms.map((r: any) => refId(r)))
    const userSet = new Set(users.map((u: any) => refId(u)))

    const issues: Array<{ entity: string; id: string; detail: string }> = []

    for (const p of progs) {
      if (!deptSet.has(refId(p.department))) {
        issues.push({ entity: 'Program', id: refId(p), detail: `Program ${p.code} references missing department` })
      }
    }
    for (const enr of enrs) {
      if (!userSet.has(refId(enr.student))) {
        issues.push({ entity: 'Enrollment', id: refId(enr), detail: 'Enrollment references missing student user' })
      }
      if (!progSet.has(refId(enr.program))) {
        issues.push({ entity: 'Enrollment', id: refId(enr), detail: 'Enrollment references missing program' })
      }
      if (!semSet.has(refId(enr.semester))) {
        issues.push({ entity: 'Enrollment', id: refId(enr), detail: 'Enrollment references missing semester' })
      }
    }
    for (const slot of tt) {
      if (!subSet.has(refId(slot.subject))) {
        issues.push({ entity: 'Timetable', id: refId(slot), detail: 'Timetable slot references missing subject' })
      }
      if (!roomSet.has(refId(slot.classroom))) {
        issues.push({ entity: 'Timetable', id: refId(slot), detail: 'Timetable slot references missing classroom' })
      }
    }

    return {
      checkedAt: new Date().toISOString(),
      healthy: issues.length === 0,
      issueCount: issues.length,
      entitiesChecked: {
        departments: depts.length,
        programs: progs.length,
        semesters: sems.length,
        subjects: subs.length,
        classrooms: rooms.length,
        enrollments: enrs.length,
        timetableSlots: tt.length,
        users: users.length,
      },
      issues: issues.slice(0, 50),
    }
  },

  async archiveAcademicYear(
    yearId: string,
    params: { confirmArchive?: boolean },
    actor: { userId: string; role: string; name?: string },
    ipAddress?: string | null
  ) {
    if (params.confirmArchive !== true) {
      throw new AppValidationError('Explicit confirmArchive: true is required before archiving an academic year.', 400)
    }

    const ay = await academicService.getAcademicYearById(yearId)
    if (!ay) throw new AppValidationError('Academic year not found.', 404)
    if (ay.isActive) {
      throw new AppValidationError(
        'Cannot archive the currently active academic year. Activate the next academic year first.',
        400
      )
    }

    let updatedSems = 0
    if (isDbConnected()) {
      await AcademicYearModel.findByIdAndUpdate(yearId, { $set: { status: 'completed', isActive: false } })
      const semRes = await SemesterModel.updateMany({ academicYear: yearId }, { $set: { status: 'completed' } })
      updatedSems = semRes.modifiedCount || 0
    } else {
      const memAy = academicService.store.academicYears.find((y) => refId(y) === yearId)
      if (memAy) {
        memAy.status = 'completed'
        memAy.isActive = false
      }
      for (const s of academicService.store.semesters) {
        if (refId(s.academicYear) === yearId) {
          s.status = 'completed'
          updatedSems += 1
        }
      }
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'ACADEMIC_YEAR_ARCHIVED',
      targetEntity: 'AcademicYear',
      targetId: yearId,
      ipAddress,
      afterValue: { academicYear: ay.name, status: 'completed', archivedSemesters: updatedSems },
      outcome: 'success',
      reason: `Archived academic year ${ay.name} (${updatedSems} semesters marked completed)`,
    })

    return {
      archived: true,
      academicYearId: yearId,
      academicYearName: ay.name,
      archivedSemestersCount: updatedSems,
    }
  },

  async exportCleanDataPackage(actor: { userId: string; role: string; name?: string }, ipAddress?: string | null) {
    const { payload, counts } = await this._collectSnapshot('full')
    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'DATA_EXPORTED',
      targetEntity: 'SystemData',
      ipAddress,
      afterValue: { collectionCounts: counts },
      outcome: 'success',
      reason: 'Exported sanitized institutional data JSON bundle (no credentials)',
    })
    return payload
  },
}

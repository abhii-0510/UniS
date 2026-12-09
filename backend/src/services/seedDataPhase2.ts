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
import { BTCSE_STUDENTS } from './seedData'
import {
  DBUU_FACULTY_SPECS,
  DBUU_CLASSROOM_SPECS,
  DBUU_SUBJECT_SPECS,
  DBUU_TIMETABLE_SLOTS,
} from './dbuuTimetableSeed'
import { academicService, refId } from './academicService'

let seededInMemory = false

/**
 * Seeds initial Phase 2 Academic, Classroom, Enrollment, and Timetable data
 * without overwriting existing user or academic records.
 */
export async function seedPhase2Data(): Promise<void> {
  try {
    // Resolve existing Phase 1 demo users (read-only lookup, never overwrites auth users)
    const [facultyAnanya, facultyVikram, studentAbhinav, studentPriya, studentSneha] = await Promise.all([
      userService.findByEmailOrErpId('faculty@dbuu.ac.in'),
      userService.findByEmailOrErpId('v.joshi@dbuu.ac.in'),
      userService.findByEmailOrErpId('student@dbuu.ac.in'),
      userService.findByEmailOrErpId('priya.n@dbuu.ac.in'),
      userService.findByEmailOrErpId('sneha.bisht@dbuu.ac.in'),
    ])

    const ananyaId = facultyAnanya ? refId(facultyAnanya) : null
    const vikramId = facultyVikram ? refId(facultyVikram) : ananyaId
    const abhinavId = studentAbhinav ? refId(studentAbhinav) : null
    const priyaId = studentPriya ? refId(studentPriya) : null
    const snehaId = studentSneha ? refId(studentSneha) : null

    // Build lookup map for DBUU faculty key -> user ID
    const allSeedUsers = await userService.getAllUsersRaw()
    const userByErp = new Map<string, string>()
    for (const u of allSeedUsers) {
      if (u.erpId) userByErp.set(String(u.erpId).toUpperCase(), refId(u))
    }
    const facultyIdByKey = new Map<string, string>()
    for (const f of DBUU_FACULTY_SPECS) {
      const uid = userByErp.get(f.erpId.toUpperCase()) || ananyaId
      if (uid) facultyIdByKey.set(f.key, uid)
    }

    if (isDbConnected()) {
      const deptCount = await DepartmentModel.countDocuments()
      if (deptCount > 0) {
        // Ensure any newly added B.Tech CSE roster students are also enrolled if missing
        const [progCse, ayActive, semCse3, allUsers, existingEnrollments] = await Promise.all([
          ProgramModel.findOne({ code: 'BTECH-CSE' }).lean(),
          AcademicYearModel.findOne({ isActive: true }).lean(),
          SemesterModel.findOne({ semesterNumber: 3, status: 'active' }).lean(),
          userService.getAllUsersRaw(),
          EnrollmentModel.find({}, { student: 1, program: 1, semester: 1 }).lean(),
        ])
        if (progCse && ayActive && semCse3) {
          const erpSet = new Set(BTCSE_STUDENTS.map((s) => s.erpId.toUpperCase()))
          const enrolledIds = new Set(existingEnrollments.map((e: any) => refId(e.student)))
          const toEnroll = allUsers.filter(
            (u) => erpSet.has(String(u.erpId || '').toUpperCase()) && !enrolledIds.has(refId(u))
          )
          if (toEnroll.length > 0) {
            await EnrollmentModel.insertMany(
              toEnroll.map((u) => ({
                student: refId(u),
                program: progCse._id,
                academicYear: ayActive._id,
                semester: semCse3._id,
                section: 'CS-3B',
                enrollmentDate: new Date('2026-08-01T00:00:00Z'),
                status: 'active',
                transferHistory: [],
              })),
              { ordered: false }
            )
          }
        }
        return // Already seeded — never overwrite existing MongoDB records
      }
      console.log('🌱 Seeding UniS Phase 2 Academic & Timetable data into MongoDB...')

      const depts = await DepartmentModel.insertMany([
        {
          name: 'Computer Science & Engineering',
          code: 'CSE',
          description: 'School of Engineering & Computing — AI, Systems & Software Engineering',
          headOfDept: ananyaId,
          contactEmail: 'hod.cse@dbuu.ac.in',
          contactPhone: '+91 135 269 4001',
          status: 'active',
        },
        {
          name: 'Biotechnology',
          code: 'BT',
          description: 'School of Biosciences & Life Sciences',
          headOfDept: vikramId,
          contactEmail: 'hod.bt@dbuu.ac.in',
          contactPhone: '+91 135 269 4002',
          status: 'active',
        },
        {
          name: 'Mechanical Engineering',
          code: 'ME',
          description: 'Thermal, Robotics & Manufacturing Engineering',
          contactEmail: 'hod.me@dbuu.ac.in',
          contactPhone: '+91 135 269 4003',
          status: 'active',
        },
        {
          name: 'Civil Engineering',
          code: 'CE',
          description: 'Structural, Geomatics & Sustainable Infrastructure',
          contactEmail: 'hod.ce@dbuu.ac.in',
          contactPhone: '+91 135 269 4004',
          status: 'active',
        },
      ])

      const [cseDept, btDept] = depts
      const programs = await ProgramModel.insertMany([
        {
          name: 'B.Tech Computer Science and Engineering',
          code: 'BTECH-CSE',
          degreeType: 'B.Tech',
          department: cseDept._id,
          duration: 4,
          totalSemesters: 8,
          description: '4-Year Undergraduate Engineering Degree with Specialization Tracks',
          status: 'active',
        },
        {
          name: 'B.Tech Biotechnology',
          code: 'BTECH-BT',
          degreeType: 'B.Tech',
          department: btDept._id,
          duration: 4,
          totalSemesters: 8,
          description: 'Bioprocess, Genetics & Molecular Biology Engineering Program',
          status: 'active',
        },
      ])

      const [btechCse, btechBt] = programs
      const years = await AcademicYearModel.insertMany([
        {
          name: '2025-26',
          startDate: new Date('2025-07-01T00:00:00Z'),
          endDate: new Date('2026-06-30T23:59:59Z'),
          isActive: false,
          status: 'completed',
        },
        {
          name: '2026-27',
          startDate: new Date('2026-07-01T00:00:00Z'),
          endDate: new Date('2027-06-30T23:59:59Z'),
          isActive: true,
          status: 'active',
        },
      ])

      const activeYear = years[1]
      const semesters = await SemesterModel.insertMany([
        {
          name: 'Odd Semester 2026 (Sem 3)',
          semesterNumber: 3,
          academicYear: activeYear._id,
          program: btechCse._id,
          startDate: new Date('2026-08-01T00:00:00Z'),
          endDate: new Date('2026-12-20T23:59:59Z'),
          status: 'active',
        },
        {
          name: 'Even Semester 2027 (Sem 4)',
          semesterNumber: 4,
          academicYear: activeYear._id,
          program: btechCse._id,
          startDate: new Date('2027-01-10T00:00:00Z'),
          endDate: new Date('2027-05-25T23:59:59Z'),
          status: 'upcoming',
        },
        {
          name: 'Odd Semester 2026 (Sem 5)',
          semesterNumber: 5,
          academicYear: activeYear._id,
          program: btechCse._id,
          startDate: new Date('2026-08-01T00:00:00Z'),
          endDate: new Date('2026-12-20T23:59:59Z'),
          status: 'active',
        },
        {
          name: 'Odd Semester 2026 (Sem 7)',
          semesterNumber: 7,
          academicYear: activeYear._id,
          program: btechCse._id,
          startDate: new Date('2026-08-01T00:00:00Z'),
          endDate: new Date('2026-12-20T23:59:59Z'),
          status: 'active',
        },
        {
          name: 'Odd Semester 2026 (Sem 3 - BT)',
          semesterNumber: 3,
          academicYear: activeYear._id,
          program: btechBt._id,
          startDate: new Date('2026-08-01T00:00:00Z'),
          endDate: new Date('2026-12-20T23:59:59Z'),
          status: 'active',
        },
      ])

      const [cseSem3, _cseSem4, cseSem5, cseSem7, btSem3] = semesters
      const semByNumDb = new Map<number, any>([
        [3, cseSem3],
        [5, cseSem5],
        [7, cseSem7],
      ])

      const subjects = await SubjectModel.insertMany([
        {
          name: 'Database Management Systems',
          code: 'CS-301',
          department: cseDept._id,
          program: btechCse._id,
          semester: cseSem3._id,
          credits: 4,
          subjectType: 'Theory',
          weeklyLectureHours: 3,
          practicalHours: 0,
          assignedFaculty: ananyaId,
          status: 'active',
        },
        {
          name: 'Data Structures & Algorithms',
          code: 'CS-302',
          department: cseDept._id,
          program: btechCse._id,
          semester: cseSem3._id,
          credits: 4,
          subjectType: 'Theory',
          weeklyLectureHours: 3,
          practicalHours: 2,
          assignedFaculty: vikramId,
          status: 'active',
        },
        {
          name: 'DBMS Practical Laboratory',
          code: 'CS-301P',
          department: cseDept._id,
          program: btechCse._id,
          semester: cseSem3._id,
          credits: 2,
          subjectType: 'Laboratory',
          weeklyLectureHours: 0,
          practicalHours: 2,
          assignedFaculty: ananyaId,
          status: 'active',
        },
        {
          name: 'Operating Systems',
          code: 'CS-303',
          department: cseDept._id,
          program: btechCse._id,
          semester: cseSem3._id,
          credits: 4,
          subjectType: 'Theory',
          weeklyLectureHours: 3,
          practicalHours: 0,
          assignedFaculty: ananyaId,
          status: 'active',
        },
        {
          name: 'Molecular Biology',
          code: 'BT-301',
          department: btDept._id,
          program: btechBt._id,
          semester: btSem3._id,
          credits: 4,
          subjectType: 'Theory',
          weeklyLectureHours: 4,
          practicalHours: 0,
          assignedFaculty: vikramId,
          status: 'active',
        },
        ...(process.env.NODE_ENV === 'test'
          ? DBUU_SUBJECT_SPECS
          : DBUU_SUBJECT_SPECS.filter((s) => s.semesterNumber === 5)
        ).map((s) => ({
          name: s.name,
          code: s.code,
          department: cseDept._id,
          program: btechCse._id,
          semester: (semByNumDb.get(s.semesterNumber) || cseSem3)._id,
          credits: s.credits,
          subjectType: s.subjectType,
          weeklyLectureHours: s.weeklyLectureHours,
          practicalHours: s.practicalHours,
          assignedFaculty: facultyIdByKey.get(s.defaultFacultyKey) || ananyaId,
          status: 'active',
        })),
      ])

      const classrooms = await ClassroomModel.insertMany([
        {
          roomNumber: 'A-204',
          building: 'Block A - Engineering',
          floor: '2nd Floor',
          locationName: 'Engineering Block A Lecture Hall 204',
          capacity: 60,
          roomType: 'Lecture Hall',
          facilities: ['Projector', 'Smart Board', 'AC', 'Wi-Fi'],
          geofenceRadius: 40,
          latitude: 30.3860,
          longitude: 77.9410,
          gpsConfigured: true,
          status: 'available',
        },
        {
          roomNumber: 'A-205',
          building: 'Block A - Engineering',
          floor: '2nd Floor',
          locationName: 'Engineering Block A Lecture Hall 205',
          capacity: 60,
          roomType: 'Lecture Hall',
          facilities: ['Projector', 'AC', 'Wi-Fi'],
          geofenceRadius: 40,
          latitude: 30.3861,
          longitude: 77.9412,
          gpsConfigured: true,
          status: 'available',
        },
        {
          roomNumber: 'LAB-101',
          building: 'Block B - Computing Labs',
          floor: '1st Floor',
          locationName: 'Computing Lab 101',
          capacity: 45,
          roomType: 'Computer Lab',
          facilities: ['45 Workstations', 'Dual Projector', 'AC', 'Gigabit LAN'],
          geofenceRadius: 40,
          latitude: 30.3858,
          longitude: 77.9408,
          gpsConfigured: true,
          status: 'available',
        },
        {
          roomNumber: 'SEMINAR HALL-1',
          building: 'Main Academic Center',
          floor: 'Ground Floor',
          locationName: 'DBUU Main Seminar Hall 1',
          capacity: 180,
          roomType: 'Seminar Hall',
          facilities: ['Audio PA System', 'Laser Projector', 'AC', 'Livestream Rig'],
          geofenceRadius: 40,
          latitude: 30.3863,
          longitude: 77.9414,
          gpsConfigured: true,
          status: 'available',
        },
        ...DBUU_CLASSROOM_SPECS.map((r) => ({
          roomNumber: r.roomNumber,
          building: r.building,
          floor: r.floor,
          locationName: r.locationName,
          capacity: r.capacity,
          roomType: r.roomType,
          facilities: r.facilities,
          geofenceRadius: 40,
          latitude: 30.3860,
          longitude: 77.9410,
          gpsConfigured: true,
          status: 'available',
        })),
      ])

      if (abhinavId) {
        await EnrollmentModel.create({
          student: abhinavId,
          program: btechCse._id,
          academicYear: activeYear._id,
          semester: cseSem3._id,
          section: 'CS-3A',
          enrollmentDate: new Date('2026-08-01T00:00:00Z'),
          status: 'active',
          transferHistory: [],
        })
      }
      if (priyaId) {
        await EnrollmentModel.create({
          student: priyaId,
          program: btechCse._id,
          academicYear: activeYear._id,
          semester: cseSem3._id,
          section: 'CS-3A',
          enrollmentDate: new Date('2026-08-01T00:00:00Z'),
          status: 'active',
          transferHistory: [],
        })
      }
      if (snehaId) {
        await EnrollmentModel.create({
          student: snehaId,
          program: btechBt._id,
          academicYear: activeYear._id,
          semester: btSem3._id,
          section: 'BT-3A',
          enrollmentDate: new Date('2026-08-01T00:00:00Z'),
          status: 'active',
          transferHistory: [],
        })
      }

      const allUsersDb = await userService.getAllUsersRaw()
      const btcseErpSetDb = new Set(BTCSE_STUDENTS.map((s) => s.erpId.toUpperCase()))
      const btcseUsersDb = allUsersDb.filter((u) => btcseErpSetDb.has(String(u.erpId || '').toUpperCase()))
      if (btcseUsersDb.length > 0) {
        await EnrollmentModel.insertMany(
          btcseUsersDb.map((u) => ({
            student: refId(u),
            program: btechCse._id,
            academicYear: activeYear._id,
            semester: (cseSem5 || cseSem3)._id,
            section: 'CS-5A',
            enrollmentDate: new Date('2026-08-01T00:00:00Z'),
            status: 'active',
            transferHistory: [],
          })),
          { ordered: false }
        )
      }

      const subBt = subjects.find((s) => s.code === 'BT-301')
      const roomSem1 = classrooms.find((c) => c.roomNumber === 'SEMINAR HALL-1')
      const subByCodeDb = new Map(subjects.map((s) => [String(s.code).toUpperCase(), s._id]))
      const roomByNumDb = new Map(classrooms.map((c) => [String(c.roomNumber).toUpperCase(), c._id]))
      if (ananyaId && vikramId) {
        const dbTimetableRows: any[] = []
        if (process.env.NODE_ENV === 'test' && subBt && roomSem1) {
          dbTimetableRows.push(
            { academicYear: activeYear._id, program: btechBt._id, semester: btSem3._id, section: 'BT-3A', subject: subBt._id, faculty: vikramId, classroom: roomSem1._id, weekday: 'Monday', startTime: '10:00', endTime: '11:00', status: 'active' },
            { academicYear: activeYear._id, program: btechBt._id, semester: btSem3._id, section: 'BT-3A', subject: subBt._id, faculty: vikramId, classroom: roomSem1._id, weekday: 'Wednesday', startTime: '14:00', endTime: '15:00', status: 'active' }
          )
        }
        const slotsToSeedDb =
          process.env.NODE_ENV === 'test'
            ? DBUU_TIMETABLE_SLOTS
            : DBUU_TIMETABLE_SLOTS.filter((s) => s.semesterNumber === 5 && s.section === 'CS-5A')
        for (const slot of slotsToSeedDb) {
          const semDoc = semByNumDb.get(slot.semesterNumber) || cseSem3
          const subId = subByCodeDb.get(slot.subjectCode.toUpperCase())
          const facId = facultyIdByKey.get(slot.facultyKey) || ananyaId
          const roomId = roomByNumDb.get(slot.roomNumber.toUpperCase())
          if (semDoc && subId && facId && roomId) {
            dbTimetableRows.push({
              academicYear: activeYear._id,
              program: btechCse._id,
              semester: semDoc._id,
              section: slot.section,
              subject: subId,
              faculty: facId,
              classroom: roomId,
              weekday: slot.weekday,
              startTime: slot.startTime,
              endTime: slot.endTime,
              status: 'active',
            })
          }
        }
        if (dbTimetableRows.length > 0) {
          await TimetableEntryModel.insertMany(dbTimetableRows)
        }
      }
      console.log('✅ Phase 2 Academic & Timetable data seeded into MongoDB.')
      return
    }

    // ─── In-Memory Fallback Seed ────────────────────────────────────────────────
    if (seededInMemory || academicService.store.departments.length > 0) return
    seededInMemory = true

    const now = new Date()
    academicService.store.departments.push(
      { _id: 'dept-cse', id: 'dept-cse', name: 'Computer Science & Engineering', code: 'CSE', description: 'School of Engineering & Computing — AI, Systems & Software Engineering', headOfDept: ananyaId, contactEmail: 'hod.cse@dbuu.ac.in', contactPhone: '+91 135 269 4001', status: 'active', createdAt: now, updatedAt: now },
      { _id: 'dept-bt', id: 'dept-bt', name: 'Biotechnology', code: 'BT', description: 'School of Biosciences & Life Sciences', headOfDept: vikramId, contactEmail: 'hod.bt@dbuu.ac.in', contactPhone: '+91 135 269 4002', status: 'active', createdAt: now, updatedAt: now },
      { _id: 'dept-me', id: 'dept-me', name: 'Mechanical Engineering', code: 'ME', description: 'Thermal, Robotics & Manufacturing Engineering', headOfDept: null, contactEmail: 'hod.me@dbuu.ac.in', contactPhone: '+91 135 269 4003', status: 'active', createdAt: now, updatedAt: now },
      { _id: 'dept-ce', id: 'dept-ce', name: 'Civil Engineering', code: 'CE', description: 'Structural, Geomatics & Sustainable Infrastructure', headOfDept: null, contactEmail: 'hod.ce@dbuu.ac.in', contactPhone: '+91 135 269 4004', status: 'active', createdAt: now, updatedAt: now }
    )

    academicService.store.programs.push(
      { _id: 'prog-btech-cse', id: 'prog-btech-cse', name: 'B.Tech Computer Science and Engineering', code: 'BTECH-CSE', degreeType: 'B.Tech', department: 'dept-cse', duration: 4, totalSemesters: 8, description: '4-Year Undergraduate Engineering Degree with Specialization Tracks', status: 'active', createdAt: now, updatedAt: now },
      { _id: 'prog-btech-bt', id: 'prog-btech-bt', name: 'B.Tech Biotechnology', code: 'BTECH-BT', degreeType: 'B.Tech', department: 'dept-bt', duration: 4, totalSemesters: 8, description: 'Bioprocess, Genetics & Molecular Biology Engineering Program', status: 'active', createdAt: now, updatedAt: now }
    )

    academicService.store.academicYears.push(
      { _id: 'ay-2025', id: 'ay-2025', name: '2025-26', startDate: new Date('2025-07-01T00:00:00Z'), endDate: new Date('2026-06-30T23:59:59Z'), isActive: false, status: 'completed', createdAt: now, updatedAt: now },
      { _id: 'ay-2026', id: 'ay-2026', name: '2026-27', startDate: new Date('2026-07-01T00:00:00Z'), endDate: new Date('2027-06-30T23:59:59Z'), isActive: true, status: 'active', createdAt: now, updatedAt: now }
    )

    academicService.store.semesters.push(
      { _id: 'sem-cse-3', id: 'sem-cse-3', name: 'Odd Semester 2026 (Sem 3)', semesterNumber: 3, academicYear: 'ay-2026', program: 'prog-btech-cse', startDate: new Date('2026-08-01T00:00:00Z'), endDate: new Date('2026-12-20T23:59:59Z'), status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sem-cse-4', id: 'sem-cse-4', name: 'Even Semester 2027 (Sem 4)', semesterNumber: 4, academicYear: 'ay-2026', program: 'prog-btech-cse', startDate: new Date('2027-01-10T00:00:00Z'), endDate: new Date('2027-05-25T23:59:59Z'), status: 'upcoming', createdAt: now, updatedAt: now },
      { _id: 'sem-cse-5', id: 'sem-cse-5', name: 'Odd Semester 2026 (Sem 5)', semesterNumber: 5, academicYear: 'ay-2026', program: 'prog-btech-cse', startDate: new Date('2026-08-01T00:00:00Z'), endDate: new Date('2026-12-20T23:59:59Z'), status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sem-cse-7', id: 'sem-cse-7', name: 'Odd Semester 2026 (Sem 7)', semesterNumber: 7, academicYear: 'ay-2026', program: 'prog-btech-cse', startDate: new Date('2026-08-01T00:00:00Z'), endDate: new Date('2026-12-20T23:59:59Z'), status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sem-bt-3', id: 'sem-bt-3', name: 'Odd Semester 2026 (Sem 3 - BT)', semesterNumber: 3, academicYear: 'ay-2026', program: 'prog-btech-bt', startDate: new Date('2026-08-01T00:00:00Z'), endDate: new Date('2026-12-20T23:59:59Z'), status: 'active', createdAt: now, updatedAt: now }
    )

    const semIdByNumMem = new Map<number, string>([
      [3, 'sem-cse-3'],
      [5, 'sem-cse-5'],
      [7, 'sem-cse-7'],
    ])

    academicService.store.subjects.push(
      { _id: 'sub-cs301', id: 'sub-cs301', name: 'Database Management Systems', code: 'CS-301', department: 'dept-cse', program: 'prog-btech-cse', semester: 'sem-cse-3', credits: 4, subjectType: 'Theory', weeklyLectureHours: 3, practicalHours: 0, assignedFaculty: ananyaId, status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sub-cs302', id: 'sub-cs302', name: 'Data Structures & Algorithms', code: 'CS-302', department: 'dept-cse', program: 'prog-btech-cse', semester: 'sem-cse-3', credits: 4, subjectType: 'Theory', weeklyLectureHours: 3, practicalHours: 2, assignedFaculty: vikramId, status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sub-cs301p', id: 'sub-cs301p', name: 'DBMS Practical Laboratory', code: 'CS-301P', department: 'dept-cse', program: 'prog-btech-cse', semester: 'sem-cse-3', credits: 2, subjectType: 'Laboratory', weeklyLectureHours: 0, practicalHours: 2, assignedFaculty: ananyaId, status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sub-cs303', id: 'sub-cs303', name: 'Operating Systems', code: 'CS-303', department: 'dept-cse', program: 'prog-btech-cse', semester: 'sem-cse-3', credits: 4, subjectType: 'Theory', weeklyLectureHours: 3, practicalHours: 0, assignedFaculty: ananyaId, status: 'active', createdAt: now, updatedAt: now },
      { _id: 'sub-bt301', id: 'sub-bt301', name: 'Molecular Biology', code: 'BT-301', department: 'dept-bt', program: 'prog-btech-bt', semester: 'sem-bt-3', credits: 4, subjectType: 'Theory', weeklyLectureHours: 4, practicalHours: 0, assignedFaculty: vikramId, status: 'active', createdAt: now, updatedAt: now },
      ...(process.env.NODE_ENV === 'test'
        ? DBUU_SUBJECT_SPECS
        : DBUU_SUBJECT_SPECS.filter((s) => s.semesterNumber === 5)
      ).map((s) => ({
        _id: s.id,
        id: s.id,
        name: s.name,
        code: s.code,
        department: 'dept-cse',
        program: 'prog-btech-cse',
        semester: semIdByNumMem.get(s.semesterNumber) || 'sem-cse-3',
        credits: s.credits,
        subjectType: s.subjectType,
        weeklyLectureHours: s.weeklyLectureHours,
        practicalHours: s.practicalHours,
        assignedFaculty: facultyIdByKey.get(s.defaultFacultyKey) || ananyaId,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      }))
    )

    academicService.store.classrooms.push(
      { _id: 'room-a204', id: 'room-a204', roomNumber: 'A-204', building: 'Block A - Engineering', floor: '2nd Floor', locationName: 'Engineering Block A Lecture Hall 204', capacity: 60, roomType: 'Lecture Hall', facilities: ['Projector', 'Smart Board', 'AC', 'Wi-Fi'], geofenceRadius: 40, latitude: 30.3860, longitude: 77.9410, gpsConfigured: true, status: 'available', createdAt: now, updatedAt: now },
      { _id: 'room-a205', id: 'room-a205', roomNumber: 'A-205', building: 'Block A - Engineering', floor: '2nd Floor', locationName: 'Engineering Block A Lecture Hall 205', capacity: 60, roomType: 'Lecture Hall', facilities: ['Projector', 'AC', 'Wi-Fi'], geofenceRadius: 40, latitude: 30.3861, longitude: 77.9412, gpsConfigured: true, status: 'available', createdAt: now, updatedAt: now },
      { _id: 'room-lab101', id: 'room-lab101', roomNumber: 'LAB-101', building: 'Block B - Computing Labs', floor: '1st Floor', locationName: 'Computing Lab 101', capacity: 45, roomType: 'Computer Lab', facilities: ['45 Workstations', 'Dual Projector', 'AC', 'Gigabit LAN'], geofenceRadius: 40, latitude: 30.3858, longitude: 77.9408, gpsConfigured: true, status: 'available', createdAt: now, updatedAt: now },
      { _id: 'room-sem1', id: 'room-sem1', roomNumber: 'SEMINAR HALL-1', building: 'Main Academic Center', floor: 'Ground Floor', locationName: 'DBUU Main Seminar Hall 1', capacity: 180, roomType: 'Seminar Hall', facilities: ['Audio PA System', 'Laser Projector', 'AC', 'Livestream Rig'], geofenceRadius: 40, latitude: 30.3863, longitude: 77.9414, gpsConfigured: true, status: 'available', createdAt: now, updatedAt: now },
      ...DBUU_CLASSROOM_SPECS.map((r) => ({
        _id: r.id,
        id: r.id,
        roomNumber: r.roomNumber,
        building: r.building,
        floor: r.floor,
        locationName: r.locationName,
        capacity: r.capacity,
        roomType: r.roomType,
        facilities: r.facilities,
        geofenceRadius: 40,
        latitude: 30.3860,
        longitude: 77.9410,
        gpsConfigured: true,
        status: 'available',
        createdAt: now,
        updatedAt: now,
      }))
    )

    if (abhinavId) {
      academicService.store.enrollments.push({
        _id: 'enr-abhinav-1',
        id: 'enr-abhinav-1',
        student: abhinavId,
        program: 'prog-btech-cse',
        academicYear: 'ay-2026',
        semester: 'sem-cse-3',
        section: 'CS-3A',
        enrollmentDate: new Date('2026-08-01T00:00:00Z'),
        status: 'active',
        transferHistory: [],
        createdAt: now,
        updatedAt: now,
      })
    }
    if (priyaId) {
      academicService.store.enrollments.push({
        _id: 'enr-priya-1',
        id: 'enr-priya-1',
        student: priyaId,
        program: 'prog-btech-cse',
        academicYear: 'ay-2026',
        semester: 'sem-cse-3',
        section: 'CS-3A',
        enrollmentDate: new Date('2026-08-01T00:00:00Z'),
        status: 'active',
        transferHistory: [],
        createdAt: now,
        updatedAt: now,
      })
    }
    if (snehaId) {
      academicService.store.enrollments.push({
        _id: 'enr-sneha-1',
        id: 'enr-sneha-1',
        student: snehaId,
        program: 'prog-btech-bt',
        academicYear: 'ay-2026',
        semester: 'sem-bt-3',
        section: 'BT-3A',
        enrollmentDate: new Date('2026-08-01T00:00:00Z'),
        status: 'active',
        transferHistory: [],
        createdAt: now,
        updatedAt: now,
      })
    }

    const allUsersMem = await userService.getAllUsersRaw()
    const btcseErpSetMem = new Set(BTCSE_STUDENTS.map((s) => s.erpId.toUpperCase()))
    for (const stu of allUsersMem) {
      if (!btcseErpSetMem.has(String(stu.erpId || '').toUpperCase())) continue
      const stuId = refId(stu)
      const enrId = `enr-${stu.erpId.toLowerCase()}`
      academicService.store.enrollments.push({
        _id: enrId,
        id: enrId,
        student: stuId,
        program: 'prog-btech-cse',
        academicYear: 'ay-2026',
        semester: 'sem-cse-5',
        section: 'CS-5A',
        enrollmentDate: new Date('2026-08-01T00:00:00Z'),
        status: 'active',
        transferHistory: [],
        createdAt: now,
        updatedAt: now,
      })
    }

    const subIdByCodeMem = new Map(DBUU_SUBJECT_SPECS.map((s) => [s.code.toUpperCase(), s.id]))
    const roomIdByNumMem = new Map(DBUU_CLASSROOM_SPECS.map((r) => [r.roomNumber.toUpperCase(), r.id]))

    if (ananyaId && vikramId) {
      if (process.env.NODE_ENV === 'test') {
        academicService.store.timetable.push(
          { _id: 'tt-bt-1', id: 'tt-bt-1', academicYear: 'ay-2026', program: 'prog-btech-bt', semester: 'sem-bt-3', section: 'BT-3A', subject: 'sub-bt301', faculty: vikramId, classroom: 'room-sem1', weekday: 'Monday', startTime: '10:00', endTime: '11:00', status: 'active', createdAt: now, updatedAt: now },
          { _id: 'tt-bt-2', id: 'tt-bt-2', academicYear: 'ay-2026', program: 'prog-btech-bt', semester: 'sem-bt-3', section: 'BT-3A', subject: 'sub-bt301', faculty: vikramId, classroom: 'room-sem1', weekday: 'Wednesday', startTime: '14:00', endTime: '15:00', status: 'active', createdAt: now, updatedAt: now }
        )
      }
      const slotsToSeedMem =
        process.env.NODE_ENV === 'test'
          ? DBUU_TIMETABLE_SLOTS
          : DBUU_TIMETABLE_SLOTS.filter((s) => s.semesterNumber === 5 && s.section === 'CS-5A')
      slotsToSeedMem.forEach((slot, idx) => {
        const subId = subIdByCodeMem.get(slot.subjectCode.toUpperCase())
        const roomId = roomIdByNumMem.get(slot.roomNumber.toUpperCase())
        const facId = facultyIdByKey.get(slot.facultyKey) || ananyaId
        const semId = semIdByNumMem.get(slot.semesterNumber) || 'sem-cse-3'
        if (!subId || !roomId) return
        const id = `tt-dbuu-${idx + 1}`
        academicService.store.timetable.push({
          _id: id,
          id,
          academicYear: 'ay-2026',
          program: 'prog-btech-cse',
          semester: semId,
          section: slot.section,
          subject: subId,
          faculty: facId,
          classroom: roomId,
          weekday: slot.weekday,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        })
      })
    }
  } catch (err: any) {
    console.warn('Phase 2 seeding warning:', err.message)
  }
}

import prisma from './prisma'
import bcrypt from 'bcryptjs'

const BCRYPT_ROUNDS = 10

// Comprehensive list of students from SOEC B.Tech CS (from uploaded documents & UI)
const RAW_STUDENTS = [
  // Primary UI demonstration students from screenshot
  { erpId: 'CS-2021-001', name: 'Ali Raza', group: 'CSE-A', school: 'SOEC', email: 'ali.raza@attendiq.edu' },
  { erpId: 'CS-2021-002', name: 'Sara Ahmed', group: 'CSE-A', school: 'SOEC', email: 'sara.ahmed@attendiq.edu' },
  { erpId: 'CS-2021-003', name: 'Hamza Malik', group: 'CSE-A', school: 'SOEC', email: 'hamza.malik@attendiq.edu' },
  { erpId: 'CS-2021-004', name: 'Ayesha Noor', group: 'CSE-A', school: 'SOEC', email: 'ayesha.noor@attendiq.edu' },
  { erpId: 'CS-2021-005', name: 'Bilal Khan', group: 'CSE-A', school: 'SOEC', email: 'bilal.khan@attendiq.edu' },

  // From SOEC student list (Image 2)
  { erpId: '24BTCSE0423', name: 'Aarti', group: 'CSE-A', school: 'SOEC', email: '24btcse0423@attendiq.edu' },
  { erpId: '24BTCSE0267', name: 'Abhay Maurya', group: 'CSE-C', school: 'SOEC', email: '24btcse0267@attendiq.edu' },
  { erpId: '24BTCSEAI0041', name: 'Abhay Maurya', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0041@attendiq.edu' },
  { erpId: '24BTCSEAI0047', name: 'Abhiman Tripathi', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0047@attendiq.edu' },
  { erpId: '24BTCSE0346', name: 'Abhishek Bandoon', group: 'CSE-F', school: 'SOEC', email: '24btcse0346@attendiq.edu' },
  { erpId: '24BTCSEAI0096', name: 'Abhishek Belwal', group: 'CSE E-G1', school: 'SOEC', email: '24btcseai0096@attendiq.edu' },
  { erpId: '24BTCSE0073', name: 'Abhishek Singh Rawat', group: 'CSE-A', school: 'SOEC', email: '24btcse0073@attendiq.edu' },
  { erpId: '24BTCSE0098', name: 'Aditya Kumar', group: 'CSE D-G1', school: 'SOEC', email: '24btcse0098@attendiq.edu' },
  { erpId: '24BTCSE0233', name: 'Aditya Mishra', group: 'CSE-A', school: 'SOEC', email: '24btcse0233@attendiq.edu' },
  { erpId: '24BTCSEAI0104', name: 'Ajay Gunwant', group: 'CSE E-G1', school: 'SOEC', email: '24btcseai0104@attendiq.edu' },
  { erpId: '24BTCSE0060', name: 'Akanksha Kumari', group: 'CSE-A', school: 'SOEC', email: '24btcse0060@attendiq.edu' },
  { erpId: '24BTCSE0260', name: 'Akash', group: 'CSE-C', school: 'SOEC', email: '24btcse0260@attendiq.edu' },
  { erpId: '24BTCSEAI0170', name: 'Akash Kumar', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0170@attendiq.edu' },
  { erpId: '24BTCSE0421', name: 'Akshay Pratap Singh', group: 'CSE-A', school: 'SOEC', email: '24btcse0421@attendiq.edu' },
  { erpId: '24BTCSE0336', name: 'Aman Gupta', group: 'CSE-C', school: 'SOEC', email: '24btcse0336@attendiq.edu' },
  { erpId: '24BTCSE0321', name: 'Aman Singh Kunwar', group: 'CSE-C', school: 'SOEC', email: '24btcse0321@attendiq.edu' },
  { erpId: '24BTCSE0196', name: 'Ananya Mishra', group: 'CSE-B', school: 'SOEC', email: '24btcse0196@attendiq.edu' },
  { erpId: '24BTCSE0369', name: 'Aniket Sapra', group: 'CSE-F', school: 'SOEC', email: '24btcse0369@attendiq.edu' },
  { erpId: '24BTCSE0235', name: 'Anish Raj', group: 'CSE-B', school: 'SOEC', email: '24btcse0235@attendiq.edu' },
  { erpId: '24BTCSEAI0026', name: 'Anjali Rani', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0026@attendiq.edu' },
  { erpId: '24BTCSEAI0111', name: 'Ankit Kumar Pandey', group: 'CSE E-G1', school: 'SOEC', email: '24btcseai0111@attendiq.edu' },
  { erpId: '24BTCSE0285', name: 'Ankit Lakhchaura', group: 'CSE-A', school: 'SOEC', email: '24btcse0285@attendiq.edu' },
  { erpId: '24BTCSEAI0025', name: 'Ankit Pandey', group: 'CSE E-G1', school: 'SOEC', email: '24btcseai0025@attendiq.edu' },
  { erpId: '24BTCSEAI0127', name: 'Anurag Parihar', group: 'CSE E-G1', school: 'SOEC', email: '24btcseai0127@attendiq.edu' },
  { erpId: '24BTCSE0264', name: 'Anurag Suyal', group: 'CSE-C', school: 'SOEC', email: '24btcse0264@attendiq.edu' },
  { erpId: '24BTCSEAI0064', name: 'Arpana Kumari', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0064@attendiq.edu' },
  { erpId: '24BTCSE0241', name: 'Arushi Saxena', group: 'CSE-C', school: 'SOEC', email: '24btcse0241@attendiq.edu' },

  // From SOEC student list (Image 1)
  { erpId: '24BTCSE0376', name: 'Nishant Kumar', group: 'CSE-A', school: 'SOEC', email: '24btcse0376@attendiq.edu' },
  { erpId: '24BTCSE0370', name: 'Nitish', group: 'CSE-A', school: 'SOEC', email: '24btcse0370@attendiq.edu' },
  { erpId: '24BTCSEAI0102', name: 'Paras Joshi', group: 'CSE D-G1', school: 'SOEC', email: '24btcseai0102@attendiq.edu' },
  { erpId: '24BTCSE0049', name: 'Pooja Sharma', group: 'CSE-A', school: 'SOEC', email: '24btcse0049@attendiq.edu' },
  { erpId: '24BTCSE0082', name: 'Pranjal Negi', group: 'CSE-A', school: 'SOEC', email: '24btcse0082@attendiq.edu' },
  { erpId: '24BTCSE0325', name: 'Pratyush Deo', group: 'CSE-C', school: 'SOEC', email: '24btcse0325@attendiq.edu' },
  { erpId: '24BTCSE0296', name: 'Prince Prashant', group: 'CSE-A', school: 'SOEC', email: '24btcse0296@attendiq.edu' },
]

async function main() {
  console.log('🌱 Seeding AttendIQ database...')

  // 1. Academic Structure
  const academicYear = await prisma.academicYear.upsert({
    where: { id: 'ay-2024-25' },
    update: {},
    create: {
      id: 'ay-2024-25',
      label: '2024-25',
      startDate: new Date('2024-07-01'),
      endDate: new Date('2025-06-30'),
      isActive: true,
    },
  })

  const semester = await prisma.semester.upsert({
    where: { id: 'sem-even-2025' },
    update: {},
    create: {
      id: 'sem-even-2025',
      academicYearId: academicYear.id,
      label: 'Spring 2025',
      startDate: new Date('2025-01-15'),
      endDate: new Date('2025-06-30'),
      isCurrent: true,
    },
  })

  const subCS301 = await prisma.subject.upsert({
    where: { id: 'sub-cs301' },
    update: {},
    create: {
      id: 'sub-cs301',
      semesterId: semester.id,
      code: 'CS301',
      name: 'Data Structures',
      department: 'Computer Science',
      credits: 4,
    },
  })

  const subCS205 = await prisma.subject.upsert({
    where: { id: 'sub-cs205' },
    update: {},
    create: {
      id: 'sub-cs205',
      semesterId: semester.id,
      code: 'CS205',
      name: 'Database Systems',
      department: 'Computer Science',
      credits: 4,
    },
  })

  const subCS403 = await prisma.subject.upsert({
    where: { id: 'sub-cs403' },
    update: {},
    create: {
      id: 'sub-cs403',
      semesterId: semester.id,
      code: 'CS403',
      name: 'Artificial Intelligence',
      department: 'Computer Science',
      credits: 3,
    },
  })

  // 2. Pre-hashed passwords
  const facultyPassword = await bcrypt.hash('Faculty@123', BCRYPT_ROUNDS)
  const studentPassword = await bcrypt.hash('Student@123', BCRYPT_ROUNDS)
  const adminPassword = await bcrypt.hash('Admin@123', BCRYPT_ROUNDS)
  const parentPassword = await bcrypt.hash('Parent@123', BCRYPT_ROUNDS)

  // 3. Faculty User: Prof. Sarah Khan
  const facultyUser = await prisma.user.upsert({
    where: { email: 'sarah.khan@attendiq.edu' },
    update: {},
    create: {
      id: 'user-faculty-sarah',
      email: 'sarah.khan@attendiq.edu',
      passwordHash: facultyPassword,
      role: 'employee',
      isActive: true,
    },
  })

  const employeeProfile = await prisma.employeeProfile.upsert({
    where: { userId: facultyUser.id },
    update: {},
    create: {
      userId: facultyUser.id,
      employeeId: 'EMP-CS-042',
      name: 'Prof. Sarah Khan',
      department: 'Computer Science Dept.',
      designation: 'Faculty',
      avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    },
  })

  // 4. Class Assignments
  const assignCS301 = await prisma.classAssignment.upsert({
    where: {
      employeeId_subjectId_sectionName: {
        employeeId: employeeProfile.id,
        subjectId: subCS301.id,
        sectionName: 'Sec A',
      },
    },
    update: {},
    create: {
      id: 'assign-cs301-a',
      employeeId: employeeProfile.id,
      subjectId: subCS301.id,
      sectionName: 'Sec A',
      roomId: 'Room B-201',
    },
  })

  const assignCS205 = await prisma.classAssignment.upsert({
    where: {
      employeeId_subjectId_sectionName: {
        employeeId: employeeProfile.id,
        subjectId: subCS205.id,
        sectionName: 'Sec A',
      },
    },
    update: {},
    create: {
      id: 'assign-cs205-a',
      employeeId: employeeProfile.id,
      subjectId: subCS205.id,
      sectionName: 'Sec A',
      roomId: 'Room B-105',
    },
  })

  const assignCS403 = await prisma.classAssignment.upsert({
    where: {
      employeeId_subjectId_sectionName: {
        employeeId: employeeProfile.id,
        subjectId: subCS403.id,
        sectionName: 'Sec A',
      },
    },
    update: {},
    create: {
      id: 'assign-cs403-a',
      employeeId: employeeProfile.id,
      subjectId: subCS403.id,
      sectionName: 'Sec A',
      roomId: 'Room B-301',
    },
  })

  // 5. Admin User
  await prisma.user.upsert({
    where: { email: 'admin@attendiq.edu' },
    update: {},
    create: {
      id: 'user-admin',
      email: 'admin@attendiq.edu',
      passwordHash: adminPassword,
      role: 'admin',
      isActive: true,
    },
  })

  // 6. Parent User (linked to Ali Raza)
  const parentUser = await prisma.user.upsert({
    where: { email: 'parent@attendiq.edu' },
    update: {},
    create: {
      id: 'user-parent',
      email: 'parent@attendiq.edu',
      passwordHash: parentPassword,
      role: 'parent',
      isActive: true,
    },
  })

  const parentProfile = await prisma.parentProfile.upsert({
    where: { userId: parentUser.id },
    update: {},
    create: {
      userId: parentUser.id,
      name: 'Tariq Raza',
      phone: '+91 98765 43210',
    },
  })

  // 7. Seed Students & Enrollments
  const studentProfiles = []
  for (const s of RAW_STUDENTS) {
    const studentUser = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        passwordHash: studentPassword,
        role: 'student',
        isActive: true,
      },
    })

    const profile = await prisma.studentProfile.upsert({
      where: { erpId: s.erpId },
      update: { name: s.name, groupName: s.group },
      create: {
        userId: studentUser.id,
        erpId: s.erpId,
        name: s.name,
        program: 'B.TECH CS',
        groupName: s.group,
        school: s.school,
      },
    })

    studentProfiles.push(profile)

    // Enroll into CS301
    await prisma.enrollment.upsert({
      where: {
        studentId_classAssignmentId: {
          studentId: profile.id,
          classAssignmentId: assignCS301.id,
        },
      },
      update: {},
      create: {
        studentId: profile.id,
        classAssignmentId: assignCS301.id,
      },
    }).catch(() => {})

    // Enroll into CS205
    await prisma.enrollment.upsert({
      where: {
        studentId_classAssignmentId: {
          studentId: profile.id,
          classAssignmentId: assignCS205.id,
        },
      },
      update: {},
      create: {
        studentId: profile.id,
        classAssignmentId: assignCS205.id,
      },
    }).catch(() => {})
  }

  // Link Ali Raza to Parent
  const aliProfile = studentProfiles.find((p) => p.erpId === 'CS-2021-001')
  if (aliProfile) {
    await prisma.parentStudent.upsert({
      where: {
        parentId_studentId: {
          parentId: parentProfile.id,
          studentId: aliProfile.id,
        },
      },
      update: {},
      create: {
        parentId: parentProfile.id,
        studentId: aliProfile.id,
      },
    }).catch(() => {})
  }

  // 8. Ongoing Attendance Session for CS301 (Matching Live Attendance from screenshot)
  const todayAt9AM = new Date()
  todayAt9AM.setHours(9, 0, 0, 0)

  const activeSession = await prisma.attendanceSession.upsert({
    where: { id: 'session-cs301-today' },
    update: {
      status: 'open',
      openedAt: todayAt9AM,
      qrChallenge: 'ATTENDIQ-CS301-CHALLENGE-SECURE-KEY-889',
      qrExpiresAt: new Date(Date.now() + 1000 * 60 * 60), // 1 hour validity for testing
    },
    create: {
      id: 'session-cs301-today',
      classAssignmentId: assignCS301.id,
      createdById: employeeProfile.id,
      status: 'open',
      scheduledAt: todayAt9AM,
      openedAt: todayAt9AM,
      qrChallenge: 'ATTENDIQ-CS301-CHALLENGE-SECURE-KEY-889',
      qrExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
    },
  })

  // 9. Seed Attendance Records for Screenshot match:
  // Ali Raza: Present, 09:02 AM, Inside
  // Sara Ahmed: Present, 09:03 AM, Inside
  // Hamza Malik: Present, 09:05 AM, Inside
  // Ayesha Noor: Absent, 09:07 AM, Outside/null
  // Bilal Khan: Present, 09:01 AM, Inside
  const recordsData = [
    { erpId: 'CS-2021-001', status: 'present', min: 2, isInside: true },
    { erpId: 'CS-2021-002', status: 'present', min: 3, isInside: true },
    { erpId: 'CS-2021-003', status: 'present', min: 5, isInside: true },
    { erpId: 'CS-2021-004', status: 'absent', min: 7, isInside: false },
    { erpId: 'CS-2021-005', status: 'present', min: 1, isInside: true },
  ]

  for (const r of recordsData) {
    const st = studentProfiles.find((p) => p.erpId === r.erpId)
    if (st) {
      const markedTime = new Date()
      markedTime.setHours(9, r.min, 0, 0)
      await prisma.attendanceRecord.upsert({
        where: {
          sessionId_studentId: {
            sessionId: activeSession.id,
            studentId: st.id,
          },
        },
        update: {
          status: r.status,
          markedAt: markedTime,
          isInside: r.isInside,
        },
        create: {
          sessionId: activeSession.id,
          studentId: st.id,
          status: r.status,
          markedAt: markedTime,
          latitude: 30.3753,
          longitude: 79.4501,
          accuracy: 5.2,
          isInside: r.isInside,
        },
      })
    }
  }

  // Also populate up to 28 present, 3 absent, 1 not marked as in screenshot
  for (let i = 5; i < Math.min(32, studentProfiles.length); i++) {
    const st = studentProfiles[i]
    let status = 'present'
    if (i >= 28 && i <= 30) status = 'absent'
    else if (i === 31) status = 'not_marked'

    const mTime = new Date()
    mTime.setHours(9, (i % 25) + 8, 0, 0)

    await prisma.attendanceRecord.upsert({
      where: {
        sessionId_studentId: {
          sessionId: activeSession.id,
          studentId: st.id,
        },
      },
      update: { status },
      create: {
        sessionId: activeSession.id,
        studentId: st.id,
        status,
        markedAt: status !== 'not_marked' ? mTime : null,
        latitude: 30.3753,
        longitude: 79.4501,
        accuracy: 8.0,
        isInside: status === 'present',
      },
    }).catch(() => {})
  }

  // 10. Geofence Policy (Main Campus SOEC)
  await prisma.geofencePolicy.upsert({
    where: { id: 'geo-main-campus' },
    update: {},
    create: {
      id: 'geo-main-campus',
      name: 'SOEC Main Academic Block',
      latitude: 30.3753,
      longitude: 79.4501,
      radiusMeters: 150.0,
      isActive: true,
    },
  })

  console.log('✅ Seeding completed successfully!')
  console.log('--------------------------------------------------')
  console.log('Demo Credentials Ready:')
  console.log('  Faculty: sarah.khan@attendiq.edu  / Faculty@123')
  console.log('  Student: ali.raza@attendiq.edu    / Student@123')
  console.log('  Admin:   admin@attendiq.edu       / Admin@123')
  console.log('  Parent:  parent@attendiq.edu      / Parent@123')
  console.log('--------------------------------------------------')
}

main()
  .catch((err) => {
    console.error('❌ Seeding error:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

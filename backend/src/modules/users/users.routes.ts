import { Router } from 'express'
import { requireAuth, requireRole } from '../../shared/middleware/requireAuth'
import prisma from '../../db/prisma'

export const usersRouter = Router()

usersRouter.use(requireAuth)

// GET /api/v1/users/students (admin or employee)
usersRouter.get('/students', requireRole('admin', 'employee'), async (req, res, next) => {
  try {
    const students = await prisma.studentProfile.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, erpId: true, name: true, program: true, groupName: true, school: true },
    })
    res.json(students)
  } catch (err) {
    next(err)
  }
})

// GET /api/v1/users/employees (admin only)
usersRouter.get('/employees', requireRole('admin'), async (req, res, next) => {
  try {
    const employees = await prisma.employeeProfile.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, employeeId: true, name: true, department: true, designation: true },
    })
    res.json(employees)
  } catch (err) {
    next(err)
  }
})

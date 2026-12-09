import type { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { AuthService } from './auth.service'

const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
  roleHint: z.enum(['student', 'employee', 'admin', 'parent']).optional(),
})

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const body = loginSchema.safeParse(req.body)
    if (!body.success) {
      return res.status(400).json({ message: 'Invalid request body', errors: body.error.errors })
    }

    const user = await AuthService.login(body.data.email, body.data.password)

    // Store user ID in session
    ;(req.session as SessionData).userId = user.id
    ;(req.session as SessionData).role = user.role

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.employeeProfile?.name ?? user.studentProfile?.name ?? user.parentProfile?.name ?? 'User',
        role: user.role,
        department: user.employeeProfile?.department,
        designation: user.employeeProfile?.designation,
        institutionId: user.employeeProfile?.employeeId ?? user.studentProfile?.erpId,
      },
    })
  } catch (err) {
    next(err)
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    req.session.destroy((err) => {
      if (err) return next(err)
      res.clearCookie('connect.sid')
      res.json({ message: 'Logged out successfully' })
    })
  } catch (err) {
    next(err)
  }
}

export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionData = req.session as SessionData
    const user = await AuthService.getUserById(sessionData.userId!)

    return res.json({
      id: user.id,
      email: user.email,
      name: user.employeeProfile?.name ?? user.studentProfile?.name ?? user.parentProfile?.name ?? 'User',
      role: user.role,
      department: user.employeeProfile?.department,
      designation: user.employeeProfile?.designation,
      institutionId: user.employeeProfile?.employeeId ?? user.studentProfile?.erpId,
    })
  } catch (err) {
    next(err)
  }
}

interface SessionData {
  userId?: string
  role?: string
}

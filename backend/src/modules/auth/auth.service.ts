import bcrypt from 'bcryptjs'
import prisma from '../../db/prisma'

export class AuthService {
  static async login(email: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: {
        employeeProfile: true,
        studentProfile: true,
        parentProfile: true,
      },
    })

    if (!user) {
      // Timing-safe comparison even for non-existent accounts
      await bcrypt.compare(password, '$2a$12$invalid.hash.to.prevent.timing')
      throw new AppError('Invalid credentials', 401)
    }

    if (!user.isActive) {
      throw new AppError('Account is inactive. Please contact your administrator.', 403)
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      throw new AppError('Invalid credentials', 401)
    }

    return user
  }

  static async getUserById(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        employeeProfile: true,
        studentProfile: true,
        parentProfile: true,
      },
    })

    if (!user) {
      throw new AppError('User not found', 404)
    }

    if (!user.isActive) {
      throw new AppError('Account is inactive', 403)
    }

    return user
  }
}

export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

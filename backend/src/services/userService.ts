import mongoose from 'mongoose'
import { UserModel, IUser, UserRole, UserStatus } from '../models/User.model'
import { DEFAULT_USERS } from './seedData'
import { isDbConnected } from '../config/db'
import { v4 as uuidv4 } from 'uuid'

// In-memory fallback dataset
let memoryUsers: any[] = [...DEFAULT_USERS]

export interface ListUsersParams {
  search?: string
  role?: string
  department?: string
  status?: string
  page?: number
  limit?: number
}

export const userService = {
  async initDb(): Promise<void> {
    if (isDbConnected()) {
      try {
        const existing = await UserModel.find({}, { erpId: 1, email: 1 }).lean()
        const existingErps = new Set(existing.map((u: any) => String(u.erpId || '').toUpperCase()))
        const existingEmails = new Set(existing.map((u: any) => String(u.email || '').toLowerCase()))
        const missing = DEFAULT_USERS.filter(
          (u) => !existingErps.has(u.erpId.toUpperCase()) && !existingEmails.has(u.email.toLowerCase())
        )
        if (missing.length > 0) {
          console.log(`🌱 Seeding ${missing.length} initial university user(s) into MongoDB...`)
          await UserModel.insertMany(missing, { ordered: false })
          console.log('✅ Initial users synced.')
        }
      } catch (e: any) {
        console.warn('Could not auto-seed MongoDB, falling back to memory store:', e.message)
      }
    }
  },

  async getAllUsersRaw(): Promise<any[]> {
    if (isDbConnected()) {
      try {
        return await UserModel.find().select('-passwordHash -faceSnapshot -faceDescriptor').lean()
      } catch (_e) {
        // fallback
      }
    }
    return memoryUsers.map((u) => {
      const copy = { ...u }
      delete copy.passwordHash
      return copy
    })
  },

  async findByEmailOrErpId(identifier: string): Promise<any | null> {
    const clean = identifier.trim().toLowerCase()
    if (isDbConnected()) {
      try {
        return await UserModel.findOne({
          $or: [{ email: clean }, { erpId: clean.toUpperCase() }],
        }).lean()
      } catch (_e) {
        // Fallback to memory
      }
    }

    return (
      memoryUsers.find(
        (u) =>
          u.email.toLowerCase() === clean ||
          u.erpId.toLowerCase() === clean.toLowerCase()
      ) || null
    )
  },

  async findForLogin(
    identifier: string,
    portal?: string
  ): Promise<{ user: any | null; ambiguous?: boolean; roleMismatch?: string }> {
    const clean = identifier.trim().toLowerCase()
    if (!clean) return { user: null }

    const normalizeRole = (r: string) =>
      r === 'employee' ? 'faculty' : r === 'parent' ? 'guardian' : r
    const targetPortal = portal && portal !== 'all' ? normalizeRole(portal.toLowerCase()) : ''

    const stripHonorific = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/^(dr|prof|mr|ms|mrs|shri|smt)\.?\s+/i, '')
        .replace(/\s+/g, ' ')

    // 1. Exact Email or ERP ID match
    const exact = await this.findByEmailOrErpId(identifier)
    if (exact) {
      const actualRole = normalizeRole(exact.role)
      if (targetPortal && actualRole !== targetPortal) {
        return { user: null, roleMismatch: actualRole }
      }
      return { user: exact }
    }

    // 2. Full Name match (supports with/without honorifics, e.g. "Mukesh Kumar" -> "Mr. Mukesh Kumar")
    const cleanNoHonorific = stripHonorific(identifier)
    let candidates: any[] = []
    if (isDbConnected()) {
      try {
        candidates = await UserModel.find({}).lean()
      } catch (_e) {
        candidates = [...memoryUsers]
      }
    } else {
      candidates = [...memoryUsers]
    }

    const nameMatches = candidates.filter((u) => {
      const uName = String(u.name || '').trim().toLowerCase()
      const uStripped = stripHonorific(uName)
      return uName === clean || uStripped === cleanNoHonorific
    })

    const scopedMatches = targetPortal
      ? nameMatches.filter((u) => normalizeRole(u.role) === targetPortal)
      : nameMatches

    if (scopedMatches.length === 1) {
      return { user: scopedMatches[0] }
    }
    if (scopedMatches.length > 1) {
      return { user: null, ambiguous: true }
    }
    if (targetPortal && nameMatches.length > 0) {
      return { user: null, roleMismatch: normalizeRole(nameMatches[0].role) }
    }
    return { user: null }
  },

  async findById(id: string): Promise<any | null> {
    if (isDbConnected()) {
      if (!mongoose.isValidObjectId(id)) return null
      return await UserModel.findById(id).lean()
    }
    return memoryUsers.find((u) => (u._id?.toString() || u.id) === id) || null
  },

  async listUsers(params: ListUsersParams) {
    const { search = '', role = '', department = '', status = '', page = 1, limit = 10 } = params

    if (isDbConnected()) {
      try {
        const query: any = {}
        if (role) {
          query.role = role === 'faculty' ? { $in: ['faculty', 'employee'] } : role
        }
        if (department) query.department = department
        if (status) query.status = status
        if (search) {
          const rgx = new RegExp(search, 'i')
          query.$or = [{ name: rgx }, { email: rgx }, { erpId: rgx }]
        }

        const total = await UserModel.countDocuments(query)
        const skip = (page - 1) * limit
        const users = await UserModel.find(query)
          .select('-passwordHash -faceSnapshot -faceDescriptor')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 })
          .lean()

        return {
          users,
          pagination: {
            total,
            page,
            limit,
            pages: Math.ceil(total / limit) || 1,
          },
        }
      } catch (_e) {
        // fallback
      }
    }

    // In-memory filtration
    let filtered = [...memoryUsers]
    if (role) {
      filtered = filtered.filter((u) =>
        role === 'faculty' ? u.role === 'faculty' || u.role === 'employee' : u.role === role
      )
    }
    if (department) {
      filtered = filtered.filter((u) => u.department === department)
    }
    if (status) {
      filtered = filtered.filter((u) => u.status === status)
    }
    if (search) {
      const s = search.toLowerCase()
      filtered = filtered.filter(
        (u) =>
          u.name.toLowerCase().includes(s) ||
          u.email.toLowerCase().includes(s) ||
          u.erpId.toLowerCase().includes(s)
      )
    }

    const total = filtered.length
    const skip = (page - 1) * limit
    const users = filtered.slice(skip, skip + limit)

    return {
      users,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    }
  },

  async createUser(userData: {
    name: string
    erpId: string
    email: string
    passwordHash: string
    role: UserRole
    universityName?: string
    universityShortName?: string
    department?: string
    semester?: number
    phone?: string
    status?: UserStatus
    profileImage?: string
  }): Promise<any> {
    if (isDbConnected()) {
      try {
        const created = await UserModel.create({
          ...userData,
          erpId: userData.erpId.toUpperCase(),
          email: userData.email.toLowerCase(),
        })
        return created.toJSON()
      } catch (err: any) {
        if (err.code === 11000) {
          throw new Error('A user with this Email or ERP ID already exists.')
        }
        throw err
      }
    }

    // Check duplicate in memory
    const existing = memoryUsers.find(
      (u) =>
        u.email.toLowerCase() === userData.email.toLowerCase() ||
        u.erpId.toUpperCase() === userData.erpId.toUpperCase()
    )
    if (existing) {
      throw new Error('A user with this Email or ERP ID already exists.')
    }

    const newUser = {
      id: `user-${uuidv4().substring(0, 8)}`,
      _id: `user-${uuidv4().substring(0, 8)}`,
      name: userData.name,
      erpId: userData.erpId.toUpperCase(),
      email: userData.email.toLowerCase(),
      passwordHash: userData.passwordHash,
      role: userData.role,
      universityName: userData.universityName?.trim() || '',
      universityShortName: userData.universityShortName?.trim().toUpperCase() || '',
      department: userData.department || 'Computer Science & Engineering',
      semester: userData.semester || 1,
      phone: userData.phone || '',
      status: userData.status || 'active',
      profileImage: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    memoryUsers.unshift(newUser)

    const sanitized = { ...newUser }
    delete (sanitized as any).passwordHash
    return sanitized
  },

  async updateUser(id: string, updateData: Partial<IUser>): Promise<any | null> {
    // Strip undefined properties
    const cleanedData: any = {}
    for (const [key, val] of Object.entries(updateData)) {
      if (val !== undefined) {
        cleanedData[key] = val
      }
    }

    if (isDbConnected()) {
      if (!mongoose.isValidObjectId(id)) return null
      return await UserModel.findByIdAndUpdate(id, { $set: cleanedData }, { new: true }).lean()
    }

    const index = memoryUsers.findIndex((u) => (u._id?.toString() || u.id) === id)
    if (index === -1) return null

    memoryUsers[index] = {
      ...memoryUsers[index],
      ...cleanedData,
      updatedAt: new Date(),
    }
    const sanitized = { ...memoryUsers[index] }
    delete (sanitized as any).passwordHash
    return sanitized
  },

  async toggleStatus(id: string): Promise<any | null> {
    const user = await this.findById(id)
    if (!user) return null
    const nextStatus = user.status === 'active' ? 'inactive' : 'active'
    return this.updateUser(id, { status: nextStatus as any })
  },

  async deleteUser(id: string): Promise<boolean> {
    if (isDbConnected()) {
      if (!mongoose.isValidObjectId(id)) return false
      const res = await UserModel.findByIdAndDelete(id)
      return Boolean(res)
    }

    const prevLen = memoryUsers.length
    memoryUsers = memoryUsers.filter((u) => (u._id?.toString() || u.id) !== id)
    return memoryUsers.length < prevLen
  },

  async getAdminStats() {
    let users = memoryUsers
    if (isDbConnected()) {
      try {
        users = await UserModel.find().lean()
      } catch (_e) {}
    }

    const students = users.filter((u) => u.role === 'student')
    const faculty = users.filter((u) => u.role === 'faculty' || u.role === 'employee')

    return {
      totalStudents: 1248, // University enrolled benchmark
      totalFaculty: 48,
      totalClassrooms: 42,
      atRiskStudents: 18,
      overallAttendance: 92.6,
      weeklyTrend: [
        { day: 'Mon', attendance: 88.5 },
        { day: 'Tue', attendance: 87.2 },
        { day: 'Wed', attendance: 91.0 },
        { day: 'Thu', attendance: 89.4 },
        { day: 'Fri', attendance: 92.6 },
      ],
      registeredCounts: {
        studentsInDb: students.length,
        facultyInDb: faculty.length,
      },
      university: {
        name: process.env.UNIVERSITY_NAME || 'UniS Campus University',
        campus: process.env.CAMPUS_LOCATION || 'Main Campus',
      },
    }
  },
}

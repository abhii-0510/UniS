import mongoose, { Schema, Document } from 'mongoose'

export type UserRole = 'admin' | 'faculty' | 'student' | 'employee' | 'guardian'
export type UserStatus = 'active' | 'inactive' | 'suspended'

export interface IUser extends Document {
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
  status: UserStatus
  profileImage?: string
  faceDescriptor?: number[]
  faceEnrolledAt?: Date | null
  faceSnapshot?: string
  faceResetAt?: Date | null
  createdAt: Date
  updatedAt: Date
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    erpId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'faculty', 'student', 'employee', 'guardian'],
      default: 'student',
    },
    universityName: { type: String, trim: true, default: '' },
    universityShortName: { type: String, trim: true, uppercase: true, default: '' },
    department: { type: String, default: 'Computer Science & Engineering' },
    semester: { type: Number, default: 1 },
    phone: { type: String, default: '' },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
    },
    profileImage: { type: String, default: '' },
    faceDescriptor: { type: [Number], default: undefined },
    faceEnrolledAt: { type: Date, default: null },
    faceSnapshot: { type: String, default: '' },
    faceResetAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as any).passwordHash
        delete (ret as any).__v
        return ret
      },
    },
  }
)

UserSchema.index({ role: 1, department: 1, status: 1 })

export const UserModel = mongoose.models.User || mongoose.model<IUser>('User', UserSchema)

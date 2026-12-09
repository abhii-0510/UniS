import mongoose, { Schema, Document } from 'mongoose'

export interface IDepartment extends Document {
  name: string
  code: string
  description?: string
  headOfDept?: mongoose.Types.ObjectId
  contactEmail?: string
  contactPhone?: string
  status: 'active' | 'inactive'
  createdAt: Date
  updatedAt: Date
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    headOfDept: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    contactEmail: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  {
    timestamps: true,
  }
)

export const DepartmentModel =
  mongoose.models.Department || mongoose.model<IDepartment>('Department', DepartmentSchema)

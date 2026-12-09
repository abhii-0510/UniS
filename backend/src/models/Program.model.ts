import mongoose, { Schema, Document } from 'mongoose'

export interface IProgram extends Document {
  name: string
  code: string
  degreeType: 'B.Tech' | 'B.Sc' | 'BBA' | 'BCA' | 'MBA' | 'M.Tech' | 'M.Sc' | 'Ph.D' | 'Other'
  department: mongoose.Types.ObjectId
  duration: number // years
  totalSemesters: number
  description?: string
  status: 'active' | 'inactive'
  createdAt: Date
  updatedAt: Date
}

const ProgramSchema = new Schema<IProgram>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    degreeType: {
      type: String,
      enum: ['B.Tech', 'B.Sc', 'BBA', 'BCA', 'MBA', 'M.Tech', 'M.Sc', 'Ph.D', 'Other'],
      required: true,
    },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    duration: { type: Number, default: 4 },
    totalSemesters: { type: Number, default: 8 },
    description: { type: String, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
)

export const ProgramModel =
  mongoose.models.Program || mongoose.model<IProgram>('Program', ProgramSchema)

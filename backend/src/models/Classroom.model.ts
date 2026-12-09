import mongoose, { Schema, Document } from 'mongoose'

export type ClassroomType = 'Lecture Hall' | 'Laboratory' | 'Seminar Hall' | 'Tutorial Room' | 'Computer Lab' | 'Workshop'

export interface IClassroom extends Document {
  roomNumber: string
  building: string
  floor?: string
  locationName?: string
  capacity: number
  roomType: ClassroomType
  facilities: string[]
  geofenceRadius: number
  latitude?: number
  longitude?: number
  gpsConfigured: boolean
  status: 'available' | 'occupied' | 'maintenance'
  createdAt: Date
  updatedAt: Date
}

const ClassroomSchema = new Schema<IClassroom>(
  {
    roomNumber: { type: String, required: true, uppercase: true, trim: true },
    building: { type: String, required: true, default: 'Block A - Engineering' },
    floor: { type: String, default: '2nd Floor' },
    locationName: { type: String, default: '' },
    capacity: { type: Number, default: 60 },
    roomType: {
      type: String,
      enum: ['Lecture Hall', 'Laboratory', 'Seminar Hall', 'Tutorial Room', 'Computer Lab', 'Workshop'],
      default: 'Lecture Hall',
    },
    facilities: [{ type: String }],
    geofenceRadius: { type: Number, default: 40, min: 5, max: 40 },
    latitude: { type: Number, default: 30.3860 },
    longitude: { type: Number, default: 77.9410 },
    gpsConfigured: { type: Boolean, default: true },
    status: { type: String, enum: ['available', 'occupied', 'maintenance'], default: 'available' },
  },
  {
    timestamps: true,
  }
)

export const ClassroomModel =
  mongoose.models.Classroom || mongoose.model<IClassroom>('Classroom', ClassroomSchema)

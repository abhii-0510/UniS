import mongoose from 'mongoose'

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/unis'

let isConnected = false

export async function connectDB(): Promise<boolean> {
  if (isConnected) return true

  try {
    const conn = await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 3000,
    })
    isConnected = true
    console.log(`✅ MongoDB Connected successfully: ${conn.connection.host}/${conn.connection.name}`)
    return true
  } catch (err: any) {
    console.warn(`⚠️  MongoDB connection error (${err.message}). Using hybrid in-memory persistence fallback for seamless Phase 1 execution.`)
    isConnected = false
    return false
  }
}

export function isDbConnected(): boolean {
  return isConnected
}

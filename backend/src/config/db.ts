import mongoose from 'mongoose'

let isConnected = false

export async function connectDB(): Promise<boolean> {
  if (isConnected) return true

  const envUri = (process.env.MONGODB_URI || '').trim()
  if (!envUri && process.env.NODE_ENV === 'production') {
    console.warn('⚠️  MONGODB_URI is not set. Using hybrid in-memory persistence fallback.')
    isConnected = false
    return false
  }

  const targetUri = envUri || 'mongodb://127.0.0.1:27017/unis'
  const timeoutMs = envUri ? 10000 : 2000

  try {
    const conn = await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: timeoutMs,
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

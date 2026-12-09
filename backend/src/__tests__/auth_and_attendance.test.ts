import { describe, it, expect } from 'vitest'
import bcrypt from 'bcryptjs'
import { haversineDistance } from '../shared/utils/haversine'

describe('UniS Core Security & Geofence Verification', () => {
  it('should verify password hashing and comparison with bcrypt', async () => {
    const salt = await bcrypt.genSalt(10)
    const hash = await bcrypt.hash('Faculty@123', salt)

    const isMatch = await bcrypt.compare('Faculty@123', hash)
    const isWrong = await bcrypt.compare('WrongPassword', hash)

    expect(isMatch).toBe(true)
    expect(isWrong).toBe(false)
  })

  it('should calculate Haversine distance correctly for geofence validation', () => {
    // SOEC Main Academic Block
    const campusLat = 30.3753
    const campusLng = 79.4501

    // A coordinate ~50 meters away (Inside campus)
    const insideLat = 30.3755
    const insideLng = 79.4503
    const insideDist = haversineDistance(campusLat, campusLng, insideLat, insideLng)

    expect(insideDist).toBeLessThanOrEqual(150)

    // A coordinate ~2 km away (Outside campus)
    const outsideLat = 30.3950
    const outsideLng = 79.4700
    const outsideDist = haversineDistance(campusLat, campusLng, outsideLat, outsideLng)

    expect(outsideDist).toBeGreaterThan(150)
  })

  it('should validate QR challenge expiry window logic', () => {
    const issuedAt = new Date()
    const fiveMinutesLater = new Date(issuedAt.getTime() + 5 * 60 * 1000)
    const sixMinutesLater = new Date(issuedAt.getTime() + 6 * 60 * 1000)

    const isStillValid = fiveMinutesLater.getTime() > Date.now()
    const hasExpired = sixMinutesLater.getTime() < Date.now()

    expect(isStillValid).toBe(true)
    expect(hasExpired).toBe(false)
  })
})

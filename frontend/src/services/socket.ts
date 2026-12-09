import { io, Socket } from 'socket.io-client'
import { resolveApiOrigin, getStoredAuthToken } from './api'

function getSocketUrl(): string | undefined {
  const origin = resolveApiOrigin()
  if (origin) return origin
  return typeof window !== 'undefined' ? window.location.origin : undefined
}

let socketInstance: Socket | null = null

export function getAttendanceSocket(): Socket | null {
  const token = getStoredAuthToken()
  if (!token) return null

  if (socketInstance && socketInstance.connected) {
    return socketInstance
  }

  if (socketInstance) {
    socketInstance.auth = { token }
    socketInstance.connect()
    return socketInstance
  }

  socketInstance = io(getSocketUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  })

  return socketInstance
}

export function disconnectAttendanceSocket() {
  if (socketInstance) {
    socketInstance.disconnect()
    socketInstance = null
  }
}

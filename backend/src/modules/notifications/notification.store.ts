// Lazy socket emitter bridge + hybrid memory store for Phase 5
type UserSocketEmitter = (room: string, event: string, payload: any) => void

let socketEmitter: UserSocketEmitter | null = null

export function registerNotificationSocketEmitter(fn: UserSocketEmitter) {
  socketEmitter = fn
}

export function emitNotificationRoom(room: string, event: string, payload: any) {
  if (socketEmitter) {
    try {
      socketEmitter(room, event, payload)
    } catch (_e) {}
  }
}

export interface ScheduledBatchJob {
  id: string
  createdBy: string
  title: string
  message: string
  category: string
  priority: 'low' | 'normal' | 'high' | 'urgent'
  targetType: string
  targetIds: string[]
  targetSection?: string | null
  actionUrl?: string | null
  scheduledFor: Date
  status: 'scheduled' | 'sent' | 'cancelled'
  createdAt: Date
  sentAt?: Date | null
}

export const phase5Store = {
  notifications: [] as any[],
  announcements: [] as any[],
  preferences: [] as any[],
  deliveries: [] as any[],
  scheduledBatches: [] as ScheduledBatchJob[],
  correctionRequests: [] as any[],
  seeded: false,
}

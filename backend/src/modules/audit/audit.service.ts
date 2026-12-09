import { v4 as uuidv4 } from 'uuid'
import { AuditLogModel, AuditOutcome } from '../../models/AuditLog.model'
import { isDbConnected } from '../../config/db'
import { Request } from 'express'

export const auditStore = {
  logs: [] as any[],
}

const SENSITIVE_KEY_PATTERN = /(password|passwordhash|secret|token|apikey|privatekey|authorization|cookie|pass|resettoken)/i

export function sanitizeAuditValue(val: any, depth = 0): any {
  if (val === null || val === undefined) return val
  if (depth > 5) return '[Truncated]'
  if (val instanceof Date) return val.toISOString()
  if (typeof val === 'string') return val.slice(0, 1000)
  if (typeof val !== 'object') return val
  if (Array.isArray(val)) return val.slice(0, 50).map((item) => sanitizeAuditValue(item, depth + 1))

  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(val)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = '[REDACTED]'
    } else {
      out[k] = sanitizeAuditValue(v, depth + 1)
    }
  }
  return out
}

export function extractRequestIp(req?: Request | null): string | null {
  if (!req) return null
  const xf = req.headers?.['x-forwarded-for']
  if (typeof xf === 'string' && xf.length > 0) return xf.split(',')[0].trim()
  return req.ip || req.socket?.remoteAddress || null
}

export interface LogAuditInput {
  actorId: string
  actorRole: string
  actorName?: string
  action: string
  targetEntity: string
  targetId?: string | null
  ipAddress?: string | null
  beforeValue?: any
  afterValue?: any
  outcome?: AuditOutcome
  reason?: string
  metadata?: any
}

export const auditService = {
  async log(entry: LogAuditInput) {
    const cleanEntry = {
      _id: `aud-${uuidv4().slice(0, 10)}`,
      id: '',
      actorId: String(entry.actorId || 'system'),
      actorRole: String(entry.actorRole || 'system'),
      actorName: String(entry.actorName || entry.actorRole || 'System').slice(0, 120),
      action: String(entry.action).toUpperCase().trim().slice(0, 80),
      targetEntity: String(entry.targetEntity).trim().slice(0, 80),
      targetId: entry.targetId ? String(entry.targetId) : null,
      ipAddress: entry.ipAddress || null,
      beforeValue: sanitizeAuditValue(entry.beforeValue ?? null),
      afterValue: sanitizeAuditValue(entry.afterValue ?? null),
      outcome: (entry.outcome || 'success') as AuditOutcome,
      reason: String(entry.reason || '').slice(0, 500),
      metadata: sanitizeAuditValue(entry.metadata ?? null),
      timestamp: new Date(),
    }
    cleanEntry.id = cleanEntry._id

    if (isDbConnected()) {
      try {
        const created = await AuditLogModel.create({
          actorId: cleanEntry.actorId,
          actorRole: cleanEntry.actorRole,
          actorName: cleanEntry.actorName,
          action: cleanEntry.action,
          targetEntity: cleanEntry.targetEntity,
          targetId: cleanEntry.targetId,
          ipAddress: cleanEntry.ipAddress,
          beforeValue: cleanEntry.beforeValue,
          afterValue: cleanEntry.afterValue,
          outcome: cleanEntry.outcome,
          reason: cleanEntry.reason,
          metadata: cleanEntry.metadata,
          timestamp: cleanEntry.timestamp,
        })
        return created.toJSON()
      } catch (_e) {
        // Fallback smoothly to memory store
      }
    }

    auditStore.logs.unshift(cleanEntry)
    if (auditStore.logs.length > 2500) auditStore.logs.length = 2500
    return cleanEntry
  },

  async queryLogs(params: {
    search?: string
    from?: string
    to?: string
    actorId?: string
    role?: string
    action?: string
    targetEntity?: string
    outcome?: string
    page?: number
    limit?: number
  } = {}) {
    const page = Math.max(1, Number(params.page) || 1)
    const limit = Math.min(200, Math.max(1, Number(params.limit) || 25))
    const skip = (page - 1) * limit

    if (isDbConnected()) {
      const q: any = {}
      if (params.actorId) q.actorId = params.actorId
      if (params.role) q.actorRole = params.role
      if (params.action) q.action = params.action.toUpperCase()
      if (params.targetEntity) q.targetEntity = params.targetEntity
      if (params.outcome) q.outcome = params.outcome
      if (params.from || params.to) {
        q.timestamp = {}
        if (params.from) q.timestamp.$gte = new Date(params.from)
        if (params.to) q.timestamp.$lte = new Date(new Date(params.to).getTime() + 86400000 - 1)
      }
      if (params.search) {
        const rgx = new RegExp(params.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        q.$or = [
          { action: rgx },
          { targetEntity: rgx },
          { targetId: rgx },
          { actorName: rgx },
          { actorId: rgx },
          { reason: rgx },
        ]
      }

      const [total, items] = await Promise.all([
        AuditLogModel.countDocuments(q),
        AuditLogModel.find(q).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
      ])

      return {
        items,
        pagination: {
          total,
          page,
          limit,
          pages: Math.max(1, Math.ceil(total / limit)),
        },
      }
    }

    let list = [...auditStore.logs]
    if (params.actorId) list = list.filter((l) => l.actorId === params.actorId)
    if (params.role) list = list.filter((l) => l.actorRole === params.role)
    if (params.action) list = list.filter((l) => l.action === params.action!.toUpperCase())
    if (params.targetEntity) list = list.filter((l) => l.targetEntity === params.targetEntity)
    if (params.outcome) list = list.filter((l) => l.outcome === params.outcome)
    if (params.from) {
      const f = new Date(params.from).getTime()
      if (!Number.isNaN(f)) list = list.filter((l) => new Date(l.timestamp).getTime() >= f)
    }
    if (params.to) {
      const t = new Date(params.to).getTime() + 86400000 - 1
      if (!Number.isNaN(t)) list = list.filter((l) => new Date(l.timestamp).getTime() <= t)
    }
    if (params.search) {
      const s = params.search.toLowerCase()
      list = list.filter(
        (l) =>
          l.action.toLowerCase().includes(s) ||
          l.targetEntity.toLowerCase().includes(s) ||
          String(l.targetId || '').toLowerCase().includes(s) ||
          String(l.actorName || '').toLowerCase().includes(s) ||
          String(l.actorId || '').toLowerCase().includes(s) ||
          String(l.reason || '').toLowerCase().includes(s)
      )
    }

    const total = list.length
    const items = list.slice(skip, skip + limit)
    return {
      items,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    }
  },

  async purgeExpiredLogs(retentionDays: number, actor: { userId: string; role: string; name?: string }) {
    const cutoff = new Date(Date.now() - Math.max(30, retentionDays) * 86400000)
    let deletedCount = 0

    if (isDbConnected()) {
      const res = await AuditLogModel.deleteMany({ timestamp: { $lt: cutoff } })
      deletedCount = res.deletedCount || 0
    } else {
      const before = auditStore.logs.length
      auditStore.logs = auditStore.logs.filter((l) => new Date(l.timestamp).getTime() >= cutoff.getTime())
      deletedCount = before - auditStore.logs.length
    }

    await this.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'AUDIT_RETENTION_PURGE',
      targetEntity: 'AuditLog',
      outcome: 'success',
      reason: `Purged ${deletedCount} audit records older than ${retentionDays} days per institutional policy`,
      metadata: { retentionDays, cutoff: cutoff.toISOString(), deletedCount },
    })

    return { deletedCount, cutoff: cutoff.toISOString() }
  },
}

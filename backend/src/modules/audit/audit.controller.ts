import { Response } from 'express'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { auditService, extractRequestIp } from './audit.service'
import { systemConfigService } from '../adminOps/systemConfig.service'

export const auditController = {
  async list(req: AuthenticatedRequest, res: Response) {
    try {
      const { search, from, to, actorId, role, action, targetEntity, outcome, page, limit } = req.query as any
      const data = await auditService.queryLogs({
        search,
        from,
        to,
        actorId,
        role,
        action,
        targetEntity,
        outcome,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 25,
      })
      return res.json({ success: true, data })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load audit logs' })
    }
  },

  async exportLogs(req: AuthenticatedRequest, res: Response) {
    try {
      const format = req.query.format === 'json' ? 'json' : 'csv'
      const { search, from, to, actorId, role, action, targetEntity, outcome } = req.query as any
      const result = await auditService.queryLogs({
        search,
        from,
        to,
        actorId,
        role,
        action,
        targetEntity,
        outcome,
        page: 1,
        limit: 200,
      })

      await auditService.log({
        actorId: req.user!.userId,
        actorRole: req.user!.role,
        actorName: req.user!.name,
        action: 'AUDIT_LOG_EXPORTED',
        targetEntity: 'AuditLog',
        ipAddress: extractRequestIp(req),
        outcome: 'success',
        reason: `Exported ${result.items.length} audit entries as ${format.toUpperCase()}`,
      })

      const dateStamp = new Date().toISOString().slice(0, 10)
      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Content-Disposition', `attachment; filename="unis_audit_logs_${dateStamp}.json"`)
        return res.send(JSON.stringify({ exportedAt: new Date().toISOString(), items: result.items }, null, 2))
      }

      const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`
      const lines = [
        'Timestamp,ActorId,ActorName,ActorRole,Action,TargetEntity,TargetId,Outcome,IP,Reason',
        ...result.items.map((l: any) =>
          [
            new Date(l.timestamp).toISOString(),
            l.actorId,
            l.actorName,
            l.actorRole,
            l.action,
            l.targetEntity,
            l.targetId || '',
            l.outcome,
            l.ipAddress || '',
            l.reason || '',
          ]
            .map(escapeCsv)
            .join(',')
        ),
      ]
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="unis_audit_logs_${dateStamp}.csv"`)
      return res.send(lines.join('\n'))
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Audit export failed' })
    }
  },

  async purgeExpired(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.body?.confirm !== true) {
        return res.status(400).json({
          success: false,
          message: 'Explicit confirmation (confirm: true) is required for retention purge.',
        })
      }
      const cfg = await systemConfigService.getConfig()
      const retentionDays = Number(req.body?.retentionDays || cfg.auditRetentionDays || 365)
      if (retentionDays < 30) {
        return res.status(400).json({
          success: false,
          message: 'Institutional audit policy forbids retention windows under 30 days.',
        })
      }
      const result = await auditService.purgeExpiredLogs(retentionDays, req.user!)
      return res.json({ success: true, data: result })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Purge failed' })
    }
  },
}

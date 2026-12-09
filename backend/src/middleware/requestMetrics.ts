import { Request, Response, NextFunction } from 'express'

export interface SystemErrorEntry {
  timestamp: string
  method?: string
  path?: string
  statusCode?: number
  message: string
}

const latencySamples: number[] = []
const recentErrors: SystemErrorEntry[] = []
let requestsTotal = 0
let apiErrorCount = 0
let socketConnectionCounter: (() => number) | null = null

export function registerSocketCountProvider(fn: () => number) {
  socketConnectionCounter = fn
}

export function getActiveSocketConnections(): number {
  return socketConnectionCounter ? socketConnectionCounter() : 0
}

export function recordSystemError(entry: Omit<SystemErrorEntry, 'timestamp'>) {
  apiErrorCount += 1
  recentErrors.unshift({
    ...entry,
    message: String(entry.message || 'Unknown error')
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
      .slice(0, 300),
    timestamp: new Date().toISOString(),
  })
  if (recentErrors.length > 50) recentErrors.length = 50
}

export function requestMetricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = process.hrtime.bigint()
  requestsTotal += 1

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000
    latencySamples.push(Number(durationMs.toFixed(2)))
    if (latencySamples.length > 500) latencySamples.shift()

    if (res.statusCode >= 500) {
      recordSystemError({
        method: req.method,
        path: req.originalUrl.split('?')[0],
        statusCode: res.statusCode,
        message: `HTTP ${res.statusCode} on ${req.method} ${req.originalUrl.split('?')[0]}`,
      })
    }
  })

  next()
}

export function getRequestMetricsSnapshot() {
  const avgResponseTimeMs =
    latencySamples.length > 0
      ? Number((latencySamples.reduce((a, b) => a + b, 0) / latencySamples.length).toFixed(2))
      : 0
  return {
    requestsTotal,
    apiErrorCount,
    avgResponseTimeMs,
    socketConnections: getActiveSocketConnections(),
    recentErrors: [...recentErrors],
  }
}

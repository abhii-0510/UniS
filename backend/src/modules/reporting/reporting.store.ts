export const reportingStore = {
  configs: [] as any[],
  reports: [] as any[],
  cache: new Map<string, { value: any; expiresAt: number }>(),
  analyticsDataset: null as { value: any; expiresAt: number } | null,
  analyticsInflight: null as Promise<any> | null,
}

export function getReportCache<T = any>(key: string): T | null {
  const hit = reportingStore.cache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    reportingStore.cache.delete(key)
    return null
  }
  return hit.value as T
}

export function setReportCache(key: string, value: any, ttlMs = 15000) {
  if (reportingStore.cache.size > 150) {
    const firstKey = reportingStore.cache.keys().next().value
    if (firstKey) reportingStore.cache.delete(firstKey)
  }
  reportingStore.cache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

export function clearReportCache() {
  reportingStore.cache.clear()
  reportingStore.analyticsDataset = null
  reportingStore.analyticsInflight = null
}

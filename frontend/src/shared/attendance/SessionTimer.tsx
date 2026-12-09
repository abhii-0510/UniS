import { useState, useEffect } from 'react'
import { Clock } from 'lucide-react'

export function SessionTimer({
  endTime,
  lateWindowEnd,
  status,
}: {
  endTime: string | Date
  lateWindowEnd: string | Date
  status: string
}) {
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (status !== 'active' && status !== 'paused') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [status])

  const endMs = new Date(endTime).getTime()
  const lateMs = new Date(lateWindowEnd).getTime()

  const formatDuration = (ms: number) => {
    if (ms <= 0) return '00:00'
    const totalSec = Math.floor(ms / 1000)
    const hrs = Math.floor(totalSec / 3600)
    const mins = Math.floor((totalSec % 3600) / 60)
    const secs = totalSec % 60
    const pad = (n: number) => String(n).padStart(2, '0')
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
  }

  const inRegularWindow = now <= endMs
  const inLateWindow = now > endMs && now <= lateMs
  const remainingMs = inRegularWindow ? endMs - now : inLateWindow ? lateMs - now : 0

  return (
    <div
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border ${
        status !== 'active'
          ? 'bg-slate-100 text-slate-600 border-slate-200'
          : inRegularWindow
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : inLateWindow
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-rose-50 text-rose-700 border-rose-200'
      }`}
    >
      <Clock className="w-3.5 h-3.5" />
      {status !== 'active' ? (
        <span className="capitalize">{status}</span>
      ) : inRegularWindow ? (
        <span>On-Time Window: {formatDuration(remainingMs)}</span>
      ) : inLateWindow ? (
        <span>Late Grace Window: {formatDuration(remainingMs)}</span>
      ) : (
        <span>Window Closed</span>
      )}
    </div>
  )
}

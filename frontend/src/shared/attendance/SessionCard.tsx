import { Clock, MapPin, Users, QrCode, ArrowRight } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { AttendanceStatusBadge } from './AttendanceStatusBadge'

export function SessionCard({
  session,
  onClick,
  actionLabel = 'Open Session',
}: {
  session: any
  onClick?: () => void
  actionLabel?: string
}) {
  const stats = session.stats || {}
  return (
    <GlassCard className="p-4 flex flex-col justify-between hover:border-emerald-300/80">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="font-mono text-xs font-bold text-emerald-700">
            {session.subjectId?.code || 'SUB'} • {session.section}
          </span>
          <AttendanceStatusBadge status={session.status} />
        </div>

        <h4 className="text-sm font-bold text-[#172033] mb-1">
          {session.subjectId?.name || 'Attendance Session'}
        </h4>
        <div className="text-[11px] font-mono text-slate-400 mb-3">{session.sessionCode}</div>

        <div className="space-y-1.5 text-xs text-[#64748B]">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-blue-500" />
            <span>
              Room {session.classroomId?.roomNumber || 'TBA'}
              {session.geofenceEnabled ? ` • ${session.geofenceRadius}m GPS` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {new Date(session.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
              {new Date(session.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              <strong>{(stats.present || 0) + (stats.late || 0)}</strong> Attended
            </span>
            {session.qrEnabled && (
              <span className="flex items-center gap-1 text-violet-700 font-semibold">
                <QrCode className="w-3.5 h-3.5" /> Rotating QR
              </span>
            )}
          </div>
        </div>
      </div>

      {onClick && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClick}
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </GlassCard>
  )
}

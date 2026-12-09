import { CheckCircle2, Clock, MapPin, ScanFace } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { AttendanceStatusBadge } from './AttendanceStatusBadge'
import { RiskFlag } from './RiskFlag'

export function StudentAttendanceCard({ record }: { record: any }) {
  if (!record) return null
  return (
    <GlassCard className="p-5 border-emerald-200 bg-gradient-to-br from-emerald-50/40 via-white to-white space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <h4 className="text-sm font-extrabold text-[#172033]">Attendance Recorded</h4>
        </div>
        <AttendanceStatusBadge status={record.status} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs p-3 rounded-xl bg-slate-50 border border-slate-100">
        <div>
          <span className="text-[#64748B] block">Timestamp</span>
          <span className="font-bold text-[#172033] flex items-center gap-1 mt-0.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {new Date(record.markedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        </div>
        <div>
          <span className="text-[#64748B] block">Server Proximity</span>
          <span className="font-bold text-emerald-700 flex items-center gap-1 mt-0.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            {record.distanceFromClassroom !== null && record.distanceFromClassroom !== undefined
              ? `${record.distanceFromClassroom}m (±${record.gpsAccuracy || 0}m)`
              : 'Manual / Verified'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#64748B]">Verification Integrity:</span>
        <div className="flex items-center gap-2">
          {record.faceVerification?.verified && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[11px] font-bold">
              <ScanFace className="w-3 h-3" />
              Face ID {record.faceVerification.confidenceScore ? `(${record.faceVerification.confidenceScore}%)` : '✓'}
            </span>
          )}
          <RiskFlag status={record.verificationStatus} flags={record.riskFlags} score={record.riskScore} />
        </div>
      </div>
    </GlassCard>
  )
}

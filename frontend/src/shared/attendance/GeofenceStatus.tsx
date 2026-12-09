import { MapPin, CheckCircle2, XCircle, Loader2, ShieldAlert } from 'lucide-react'

export function GeofenceStatus({
  state,
  distanceMeters,
  allowedRadius,
  accuracy,
  error,
}: {
  state: 'idle' | 'locating' | 'verified' | 'outside' | 'error'
  distanceMeters?: number | null
  allowedRadius?: number
  accuracy?: number | null
  error?: string | null
}) {
  if (state === 'locating') {
    return (
      <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-blue-800">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600 flex-shrink-0" />
        <span>Acquiring high-accuracy GPS location (only active during check-in)...</span>
      </div>
    )
  }

  if (state === 'verified') {
    return (
      <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-800">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <div>
            <div className="font-bold">Inside Classroom Geofence</div>
            <div className="text-[11px]">
              Server Distance: <strong>{distanceMeters}m</strong> / {allowedRadius}m radius
              {accuracy ? ` • Accuracy ±${Math.round(accuracy)}m` : ''}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (state === 'outside') {
    return (
      <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
        <XCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Outside Classroom Geofence</div>
          <div className="text-[11px]">{error || `Measured ${distanceMeters}m away (allowed ${allowedRadius}m).`}</div>
        </div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
        <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Location Verification Issue</div>
          <div className="text-[11px]">{error}</div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs text-[#64748B]">
      <MapPin className="w-4 h-4 text-blue-500 flex-shrink-0" />
      <span>Location permission is requested only during active attendance verification.</span>
    </div>
  )
}

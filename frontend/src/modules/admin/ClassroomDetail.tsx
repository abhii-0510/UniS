import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Layers, Users, MapPin, Compass, ArrowLeft } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { WeeklyCalendarGrid } from '../../shared/ui/WeeklyCalendarGrid'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { classroomsApi } from '../../services/api'

export function ClassroomDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [room, setRoom] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      if (!id) return
      setIsLoading(true)
      try {
        const res = await classroomsApi.getOne(id)
        if (res.success) setRoom(res.data)
      } catch (err: any) {
        setError(err.response?.data?.message || 'Classroom not found')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [id])

  if (isLoading) return <LoadingSkeleton rows={6} />
  if (error || !room) return <ErrorState message={error || 'Classroom not found'} onRetry={() => navigate('/admin/classrooms')} />

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Classroom ${room.roomNumber}`}
        subtitle={`${room.building} • ${room.floor} • ${room.roomType}`}
        badge={room.status?.toUpperCase()}
        breadcrumbs={[
          { label: 'Classrooms', href: '/admin/classrooms' },
          { label: room.roomNumber },
        ]}
        actions={
          <SecondaryButton size="sm" onClick={() => navigate('/admin/classrooms')} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
            All Classrooms
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Seating Capacity" value={`${room.capacity} seats`} icon={Users} color="emerald" />
        <StatCard title="Room Type" value={room.roomType} icon={Layers} color="blue" />
        <StatCard title="Geofence Radius" value={`${room.geofenceRadius} m`} icon={Compass} color="violet" subtitle="Phase 3 prep field" />
        <StatCard
          title="GPS Anchor"
          value={`${Number(room.latitude || 0).toFixed(3)}, ${Number(room.longitude || 0).toFixed(3)}`}
          icon={MapPin}
          color="amber"
          subtitle="Coordinates"
        />
      </div>

      {Array.isArray(room.facilities) && room.facilities.length > 0 && (
        <GlassCard className="p-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#172033] mr-2">Available Facilities:</span>
          {room.facilities.map((fac: string, i: number) => (
            <span key={i} className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {fac}
            </span>
          ))}
        </GlassCard>
      )}

      <div>
        <h3 className="text-base font-bold text-[#172033] mb-3">Weekly Classroom Occupancy Schedule</h3>
        <WeeklyCalendarGrid entries={room.schedule || []} emptyText="Room free" />
      </div>
    </div>
  )
}

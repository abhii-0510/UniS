import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Shield, Save, Sliders, Navigation, CheckCircle2, XCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LocationVerificationCard } from '../../shared/attendance'
import { classroomsApi } from '../../services/api'
import { useSystemConfig } from '../system/SystemConfigContext'

function calcHaversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

export function GeofencingConfig() {
  const { config } = useSystemConfig()
  const [classrooms, setClassrooms] = useState<any[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [lat, setLat] = useState(config.defaultCampusLatitude)
  const [lng, setLng] = useState(config.defaultCampusLongitude)
  const [radius, setRadius] = useState(40)
  const [testLat, setTestLat] = useState(config.defaultCampusLatitude)
  const [testLng, setTestLng] = useState(config.defaultCampusLongitude)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const res = await classroomsApi.list()
        if (res.success && res.data?.length) {
          setClassrooms(res.data)
          const first = res.data[0]
          setSelectedId(first._id || first.id)
          setLat(Number(first.latitude || 30.3860))
          setLng(Number(first.longitude || 77.9410))
          setRadius(Math.min(40, Number(first.geofenceRadius || 40)))
          setTestLat(Number(first.latitude || 30.3860))
          setTestLng(Number(first.longitude || 77.9410))
        }
      } catch (_e) {}
    }
    load()
  }, [])

  const handleRoomChange = (id: string) => {
    setSelectedId(id)
    const room = classrooms.find((c) => (c._id || c.id) === id)
    if (room) {
      setLat(Number(room.latitude || 30.3860))
      setLng(Number(room.longitude || 77.9410))
      setRadius(Math.min(40, Number(room.geofenceRadius || 40)))
      setTestLat(Number(room.latitude || 30.3860))
      setTestLng(Number(room.longitude || 77.9410))
    }
  }

  const handleSave = async () => {
    if (!selectedId) return
    setIsSaving(true)
    try {
      await classroomsApi.update(selectedId, {
        latitude: lat,
        longitude: lng,
        geofenceRadius: radius,
      })
      toast.success('Classroom GPS geofence updated in database!')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save coordinates')
    } finally {
      setIsSaving(false)
    }
  }

  const selectedRoom = classrooms.find((c) => (c._id || c.id) === selectedId)
  const testDist = calcHaversine(lat, lng, testLat, testLng)
  const isInside = testDist <= radius

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classroom GPS Geofencing Configuration"
        subtitle="Calibrate exact classroom latitude, longitude & allowed proximity radii using OpenStreetMap."
        actions={<Shield className="w-6 h-6 text-emerald-600" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          <LocationVerificationCard
            classroomName={selectedRoom?.roomNumber || config.campusLocation || 'Campus'}
            classroomLat={lat}
            classroomLng={lng}
            radiusMeters={radius}
            studentLat={testLat}
            studentLng={testLng}
            distanceMeters={testDist}
            heightClass="h-80"
            onPickLocation={(pickedLat, pickedLng) => {
              setLat(pickedLat)
              setLng(pickedLng)
            }}
          />

          <GlassCard className="p-4 space-y-3">
            <div className="text-xs font-bold text-[#172033] uppercase tracking-wider flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-blue-600" /> Geofence Proximity Test Simulator
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <FormInput
                label="Test Latitude"
                type="number"
                step="0.0001"
                value={String(testLat)}
                onChange={(e) => setTestLat(parseFloat(e.target.value) || 0)}
              />
              <FormInput
                label="Test Longitude"
                type="number"
                step="0.0001"
                value={String(testLng)}
                onChange={(e) => setTestLng(parseFloat(e.target.value) || 0)}
              />
              <div
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                  isInside ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {isInside ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
                <span>{isInside ? `INSIDE (${testDist}m)` : `OUTSIDE (${testDist}m)`}</span>
              </div>
            </div>
          </GlassCard>
        </div>

        <div className="lg:col-span-5">
          <GlassCard className="p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600" /> Classroom Anchor Settings
            </h3>

            <SelectInput
              label="Target Classroom"
              value={selectedId}
              onChange={(e) => handleRoomChange(e.target.value)}
              options={classrooms.map((c) => ({
                value: c._id || c.id,
                label: `${c.roomNumber} — ${c.building}`,
              }))}
            />

            <div>
              <div className="flex justify-between text-xs font-bold text-[#172033] mb-1">
                <span>Allowed Radius (Max 40m)</span>
                <span className="text-emerald-700">{radius} metres</span>
              </div>
              <input
                type="range"
                min="5"
                max="40"
                step="1"
                value={radius}
                onChange={(e) => setRadius(Math.min(40, Math.max(5, parseInt(e.target.value, 10) || 40)))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormInput
                label="Latitude"
                type="number"
                step="0.0001"
                value={String(lat)}
                onChange={(e) => setLat(parseFloat(e.target.value) || 0)}
              />
              <FormInput
                label="Longitude"
                type="number"
                step="0.0001"
                value={String(lng)}
                onChange={(e) => setLng(parseFloat(e.target.value) || 0)}
              />
            </div>

            <PrimaryButton
              type="button"
              onClick={handleSave}
              isLoading={isSaving}
              icon={<Save className="w-4 h-4" />}
              className="w-full"
            >
              Save Classroom Geofence
            </PrimaryButton>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}

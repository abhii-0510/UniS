import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { MapPin, Compass } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'

export interface LocationVerificationCardProps {
  classroomName: string
  classroomLat: number
  classroomLng: number
  radiusMeters: number
  studentLat?: number | null
  studentLng?: number | null
  distanceMeters?: number | null
  heightClass?: string
  onPickLocation?: (lat: number, lng: number) => void
}

export function LocationVerificationCard({
  classroomName,
  classroomLat,
  classroomLng,
  radiusMeters,
  studentLat,
  studentLng,
  distanceMeters,
  heightClass = 'h-56',
  onPickLocation,
}: LocationVerificationCardProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)

  useEffect(() => {
    if (!mapContainerRef.current) return

    // Destroy previous instance cleanly on updates or StrictMode unmount
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
    }

    const safeLat = Number.isFinite(classroomLat) ? classroomLat : 30.3860
    const safeLng = Number.isFinite(classroomLng) ? classroomLng : 77.9410
    const safeRadius = Math.min(40, Math.max(5, Number(radiusMeters) || 40))

    const map = L.map(mapContainerRef.current, {
      center: [safeLat, safeLng],
      zoom: 18,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map)

    if (onPickLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)))
      })
    }

    // Geofence circle
    L.circle([safeLat, safeLng], {
      radius: safeRadius,
      color: '#10B981',
      fillColor: '#10B981',
      fillOpacity: 0.16,
      weight: 2,
    }).addTo(map)

    // Classroom center marker
    L.circleMarker([safeLat, safeLng], {
      radius: 7,
      color: '#047857',
      fillColor: '#10B981',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(`Classroom ${classroomName} (${safeRadius}m radius)`)
      .addTo(map)

    // Student GPS marker if provided
    if (studentLat !== undefined && studentLat !== null && studentLng !== undefined && studentLng !== null) {
      const inside = distanceMeters !== undefined && distanceMeters !== null ? distanceMeters <= safeRadius : true
      L.circleMarker([studentLat, studentLng], {
        radius: 7,
        color: inside ? '#1D4ED8' : '#BE123C',
        fillColor: inside ? '#3B82F6' : '#E65362',
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`Your Device GPS${distanceMeters !== undefined ? ` (${distanceMeters}m away)` : ''}`)
        .addTo(map)

      const bounds = L.latLngBounds([
        [safeLat, safeLng],
        [studentLat, studentLng],
      ])
      map.fitBounds(bounds.pad(0.45), { maxZoom: 18 })
    }

    mapInstanceRef.current = map
    return () => {
      map.remove()
      mapInstanceRef.current = null
    }
  }, [classroomName, classroomLat, classroomLng, radiusMeters, studentLat, studentLng, distanceMeters, onPickLocation])

  const cappedRadius = Math.min(40, Math.max(5, Number(radiusMeters) || 40))

  return (
    <GlassCard className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#172033] flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-blue-600" />
          Campus Geofence Map • Room {classroomName}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-blue-50/80 text-blue-700 font-bold border border-blue-200/80 flex items-center gap-1">
          <Compass className="w-3 h-3" /> {cappedRadius}m Radius (Max 40m)
        </span>
      </div>

      <div
        ref={mapContainerRef}
        className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-white/80 z-0 ${onPickLocation ? 'cursor-crosshair' : ''}`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] font-mono">
        <span>Anchor: {classroomLat.toFixed(5)}, {classroomLng.toFixed(5)}</span>
        <span>{onPickLocation ? 'Click map to adjust classroom pin' : 'Carto / Leaflet'}</span>
      </div>
    </GlassCard>
  )
}

import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { MapPin, Compass, Crosshair } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { useSystemConfig } from '../../modules/system/SystemConfigContext'
import { requestDeviceLocation } from '../utils/geolocation'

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

let googleMapsLoaderPromise: Promise<any> | null = null

function loadGoogleMapsSdk(apiKey: string): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if ((window as any).google?.maps) return Promise.resolve((window as any).google.maps)
  if (googleMapsLoaderPromise) return googleMapsLoaderPromise

  googleMapsLoaderPromise = new Promise((resolve, reject) => {
    const prevAuthFail = (window as any).gm_authFailure
    ;(window as any).gm_authFailure = () => {
      googleMapsLoaderPromise = null
      if (typeof prevAuthFail === 'function') prevAuthFail()
      reject(new Error('Google Maps authentication failed'))
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`
    script.async = true
    script.defer = true
    script.onload = () => {
      if ((window as any).google?.maps) resolve((window as any).google.maps)
      else {
        googleMapsLoaderPromise = null
        reject(new Error('Google Maps SDK unavailable'))
      }
    }
    script.onerror = () => {
      googleMapsLoaderPromise = null
      reject(new Error('Failed to load Google Maps SDK'))
    }
    document.head.appendChild(script)
  })

  return googleMapsLoaderPromise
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
  const { config } = useSystemConfig()
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const [mapEngine, setMapEngine] = useState<'google' | 'leaflet'>('leaflet')
  const [isLocatingPin, setIsLocatingPin] = useState(false)

  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || config.googleMapsApiKey || '').trim()

  useEffect(() => {
    let cancelled = false
    const container = mapContainerRef.current
    if (!container) return

    const safeLat = Number.isFinite(classroomLat) ? classroomLat : 30.3860
    const safeLng = Number.isFinite(classroomLng) ? classroomLng : 77.9410
    const safeRadius = Math.min(40, Math.max(5, Number(radiusMeters) || 40))

    const destroyLeaflet = () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      if (mapContainerRef.current) {
        delete (mapContainerRef.current as any)._leaflet_id
      }
    }

    const mountLeafletFallback = () => {
      if (cancelled || !mapContainerRef.current) return
      destroyLeaflet()
      mapContainerRef.current.innerHTML = ''
      setMapEngine('leaflet')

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

      L.circle([safeLat, safeLng], {
        radius: safeRadius,
        color: '#10B981',
        fillColor: '#10B981',
        fillOpacity: 0.16,
        weight: 2,
      }).addTo(map)

      L.circleMarker([safeLat, safeLng], {
        radius: 7,
        color: '#047857',
        fillColor: '#10B981',
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`Classroom ${classroomName} (${safeRadius}m radius)`)
        .addTo(map)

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
    }

    if (!apiKey) {
      mountLeafletFallback()
      return () => {
        cancelled = true
        destroyLeaflet()
      }
    }

    loadGoogleMapsSdk(apiKey)
      .then((gmaps) => {
        if (cancelled || !mapContainerRef.current) return
        destroyLeaflet()
        mapContainerRef.current.innerHTML = ''
        setMapEngine('google')

        const center = { lat: safeLat, lng: safeLng }
        const gMap = new gmaps.Map(mapContainerRef.current, {
          center,
          zoom: 18,
          mapTypeControl: true,
          streetViewControl: false,
          fullscreenControl: false,
        })

        new gmaps.Circle({
          map: gMap,
          center,
          radius: safeRadius,
          strokeColor: '#10B981',
          strokeOpacity: 0.9,
          strokeWeight: 2,
          fillColor: '#10B981',
          fillOpacity: 0.18,
          clickable: false,
        })

        new gmaps.Marker({
          map: gMap,
          position: center,
          title: `Classroom ${classroomName} (${safeRadius}m radius)`,
        })

        if (studentLat !== undefined && studentLat !== null && studentLng !== undefined && studentLng !== null) {
          const studentPos = { lat: studentLat, lng: studentLng }
          const inside = distanceMeters !== undefined && distanceMeters !== null ? distanceMeters <= safeRadius : true
          new gmaps.Marker({
            map: gMap,
            position: studentPos,
            title: `Your Device GPS${distanceMeters !== undefined ? ` (${distanceMeters}m away)` : ''}`,
            icon: {
              path: gmaps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: inside ? '#3B82F6' : '#E65362',
              fillOpacity: 1,
              strokeColor: inside ? '#1D4ED8' : '#BE123C',
              strokeWeight: 2,
            },
          })
          const bounds = new gmaps.LatLngBounds()
          bounds.extend(center)
          bounds.extend(studentPos)
          gMap.fitBounds(bounds, 50)
        }

        if (onPickLocation) {
          gMap.addListener('click', (e: any) => {
            if (!e?.latLng) return
            onPickLocation(Number(e.latLng.lat().toFixed(6)), Number(e.latLng.lng().toFixed(6)))
          })
        }
      })
      .catch(() => {
        mountLeafletFallback()
      })

    return () => {
      cancelled = true
      destroyLeaflet()
    }
  }, [apiKey, classroomName, classroomLat, classroomLng, radiusMeters, studentLat, studentLng, distanceMeters, onPickLocation])

  const cappedRadius = Math.min(40, Math.max(5, Number(radiusMeters) || 40))

  const handleUseMyLocation = () => {
    if (!onPickLocation || !navigator.geolocation) return
    setIsLocatingPin(true)
    requestDeviceLocation(
      (pos) => {
        setIsLocatingPin(false)
        onPickLocation(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6)))
      },
      () => {
        setIsLocatingPin(false)
      }
    )
  }

  return (
    <GlassCard className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#172033] flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-blue-600" />
          Campus Geofence Map • Room {classroomName}
        </span>
        <div className="flex items-center gap-2">
          {onPickLocation && (
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLocatingPin}
              className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
            >
              <Crosshair className="w-3 h-3" />
              {isLocatingPin ? 'Locating...' : 'Pin My GPS'}
            </button>
          )}
          <span className="px-2 py-0.5 rounded-full bg-blue-50/80 text-blue-700 font-bold border border-blue-200/80 flex items-center gap-1">
            <Compass className="w-3 h-3" /> {cappedRadius}m Radius (Max 40m)
          </span>
        </div>
      </div>

      <div
        ref={mapContainerRef}
        className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-white/80 z-0 ${onPickLocation ? 'cursor-crosshair' : ''}`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] font-mono">
        <span>Anchor: {classroomLat.toFixed(5)}, {classroomLng.toFixed(5)}</span>
        <span>
          {onPickLocation
            ? `Click map to adjust • ${mapEngine === 'google' ? 'Google Maps' : 'Carto / Leaflet'}`
            : mapEngine === 'google'
            ? 'Google Maps'
            : 'Carto / Leaflet'}
        </span>
      </div>
    </GlassCard>
  )
}

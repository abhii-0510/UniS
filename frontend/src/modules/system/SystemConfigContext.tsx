import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react'
import { publicSystemApi } from '../../services/api'

export interface UniversityOption {
  id: string
  name: string
  shortName: string
  campusLocation: string
  latitude: number
  longitude: number
  isConfiguredDefault?: boolean
}

export interface PublicSystemConfig {
  universityName: string
  universityShortName: string
  brandTagline: string
  campusLocation: string
  defaultCampusLatitude: number
  defaultCampusLongitude: number
  logoUrl?: string
  guardianPortalEnabled: boolean
  attendanceMinThreshold: number
  googleClientId?: string
  googleMapsApiKey?: string
}

export const FALLBACK_UNIVERSITIES: UniversityOption[] = [
  {
    id: 'dbuu-dehradun',
    name: 'Dev Bhoomi Uttarakhand University',
    shortName: 'DBUU',
    campusLocation: 'Naugaon, Manduwala, Dehradun, Uttarakhand',
    latitude: 30.3837,
    longitude: 77.9330,
  },
  {
    id: 'upes-dehradun',
    name: 'UPES (University of Petroleum & Energy Studies)',
    shortName: 'UPES',
    campusLocation: 'Bidholi, Dehradun, Uttarakhand',
    latitude: 30.4159,
    longitude: 77.9670,
  },
  {
    id: 'geu-dehradun',
    name: 'Graphic Era (Deemed to be University)',
    shortName: 'GEU',
    campusLocation: 'Clement Town, Dehradun, Uttarakhand',
    latitude: 30.2675,
    longitude: 77.9959,
  },
  {
    id: 'dit-dehradun',
    name: 'DIT University',
    shortName: 'DITU',
    campusLocation: 'Mussoorie Diversion Rd, Dehradun, Uttarakhand',
    latitude: 30.3992,
    longitude: 78.0753,
  },
  {
    id: 'uttaranchal-dehradun',
    name: 'Uttaranchal University',
    shortName: 'UU',
    campusLocation: 'Prem Nagar, Dehradun, Uttarakhand',
    latitude: 30.3165,
    longitude: 78.0322,
  },
  {
    id: 'iit-roorkee',
    name: 'Indian Institute of Technology Roorkee',
    shortName: 'IITR',
    campusLocation: 'Roorkee, Uttarakhand',
    latitude: 29.8663,
    longitude: 77.8962,
  },
  {
    id: 'du-delhi',
    name: 'University of Delhi (North Campus)',
    shortName: 'DU',
    campusLocation: 'North Campus, New Delhi',
    latitude: 28.6876,
    longitude: 77.2100,
  },
  {
    id: 'bits-pilani',
    name: 'BITS Pilani',
    shortName: 'BITS',
    campusLocation: 'Pilani, Rajasthan',
    latitude: 28.3673,
    longitude: 75.6035,
  },
  {
    id: 'vit-vellore',
    name: 'Vellore Institute of Technology',
    shortName: 'VIT',
    campusLocation: 'Vellore, Tamil Nadu',
    latitude: 12.9692,
    longitude: 79.1559,
  },
  {
    id: 'mahe-manipal',
    name: 'Manipal Academy of Higher Education',
    shortName: 'MAHE',
    campusLocation: 'Manipal, Karnataka',
    latitude: 13.3470,
    longitude: 74.7880,
  },
]

const SELECTED_UNI_STORAGE_KEY = 'unis_selected_university'

function readSavedUniversity(): UniversityOption | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(SELECTED_UNI_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

const DEFAULT_PUBLIC_CONFIG: PublicSystemConfig = {
  universityName: 'Select Your University',
  universityShortName: 'CAMPUS',
  brandTagline: 'Every Presence Verified. Every Campus Smarter.',
  campusLocation: 'Main Campus',
  defaultCampusLatitude: 30.3860,
  defaultCampusLongitude: 77.9410,
  logoUrl: '',
  guardianPortalEnabled: true,
  attendanceMinThreshold: 75,
  googleClientId: '',
  googleMapsApiKey: '',
}

interface SystemConfigContextType {
  config: PublicSystemConfig
  universities: UniversityOption[]
  selectedUniversity: UniversityOption | null
  selectUniversity: (uni: UniversityOption | null) => void
  refreshConfig: (options?: { resetUniversitySelection?: boolean }) => Promise<void>
}

const SystemConfigContext = createContext<SystemConfigContextType>({
  config: DEFAULT_PUBLIC_CONFIG,
  universities: FALLBACK_UNIVERSITIES,
  selectedUniversity: null,
  selectUniversity: () => {},
  refreshConfig: async () => {},
})

export function SystemConfigProvider({ children }: { children: ReactNode }) {
  const [serverConfig, setServerConfig] = useState<PublicSystemConfig>(DEFAULT_PUBLIC_CONFIG)
  const [universities, setUniversities] = useState<UniversityOption[]>(FALLBACK_UNIVERSITIES)
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityOption | null>(() => readSavedUniversity())

  const refreshConfig = useCallback(async (options?: { resetUniversitySelection?: boolean }) => {
    if (options?.resetUniversitySelection) {
      try {
        window.localStorage.removeItem(SELECTED_UNI_STORAGE_KEY)
      } catch {}
      setSelectedUniversity(null)
    }

    try {
      const [cfgRes, uniRes] = await Promise.allSettled([
        publicSystemApi.getConfig(),
        publicSystemApi.listUniversities(),
      ])

      if (cfgRes.status === 'fulfilled' && cfgRes.value?.success && cfgRes.value?.data) {
        const d = cfgRes.value.data
        const cleanUniName =
          d.universityName === 'UniS Campus University' || d.universityName === 'Campus Portal'
            ? DEFAULT_PUBLIC_CONFIG.universityName
            : d.universityName
        const cleanShort =
          d.universityShortName === 'UNIS'
            ? DEFAULT_PUBLIC_CONFIG.universityShortName
            : d.universityShortName
        setServerConfig({
          ...DEFAULT_PUBLIC_CONFIG,
          ...d,
          universityName: cleanUniName || DEFAULT_PUBLIC_CONFIG.universityName,
          universityShortName: cleanShort || DEFAULT_PUBLIC_CONFIG.universityShortName,
          defaultCampusLatitude: Number(d.defaultCampusLatitude) || DEFAULT_PUBLIC_CONFIG.defaultCampusLatitude,
          defaultCampusLongitude: Number(d.defaultCampusLongitude) || DEFAULT_PUBLIC_CONFIG.defaultCampusLongitude,
        })
      }

      if (uniRes.status === 'fulfilled' && uniRes.value?.success && Array.isArray(uniRes.value?.data) && uniRes.value.data.length > 0) {
        setUniversities(uniRes.value.data)
      }
    } catch {
      // Safe fallback to universal defaults
    }
  }, [])

  useEffect(() => {
    refreshConfig()
  }, [refreshConfig])

  const selectUniversity = useCallback((uni: UniversityOption | null) => {
    setSelectedUniversity(uni)
    try {
      if (uni) {
        window.localStorage.setItem(SELECTED_UNI_STORAGE_KEY, JSON.stringify(uni))
      } else {
        window.localStorage.removeItem(SELECTED_UNI_STORAGE_KEY)
      }
    } catch {}
  }, [])

  const config = useMemo<PublicSystemConfig>(() => {
    if (!selectedUniversity) return serverConfig
    return {
      ...serverConfig,
      universityName: selectedUniversity.name,
      universityShortName: selectedUniversity.shortName,
      campusLocation: selectedUniversity.campusLocation || serverConfig.campusLocation,
      defaultCampusLatitude: Number(selectedUniversity.latitude) || serverConfig.defaultCampusLatitude,
      defaultCampusLongitude: Number(selectedUniversity.longitude) || serverConfig.defaultCampusLongitude,
    }
  }, [serverConfig, selectedUniversity])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `UniS | ${config.universityName} — ${config.brandTagline}`
    }
  }, [config.universityName, config.brandTagline])

  return (
    <SystemConfigContext.Provider
      value={{
        config,
        universities,
        selectedUniversity,
        selectUniversity,
        refreshConfig,
      }}
    >
      {children}
    </SystemConfigContext.Provider>
  )
}

export function useSystemConfig() {
  return useContext(SystemConfigContext)
}

import { systemConfigService } from './systemConfig.service'

export interface UniversityDirectoryEntry {
  id: string
  name: string
  shortName: string
  campusLocation: string
  latitude: number
  longitude: number
  isConfiguredDefault?: boolean
}

export const BUILTIN_UNIVERSITY_DIRECTORY: UniversityDirectoryEntry[] = [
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

export async function getUniversityDirectory(): Promise<UniversityDirectoryEntry[]> {
  const cfg = await systemConfigService.getConfig().catch(() => null)
  const list = BUILTIN_UNIVERSITY_DIRECTORY.map((u) => ({ ...u }))

  if (cfg?.universityName?.trim()) {
    const cleanName = cfg.universityName.trim()
    const isGenericPlaceholder = [
      'unis campus university',
      'campus portal',
      'select your university',
    ].includes(cleanName.toLowerCase())

    const matchIndex = list.findIndex(
      (item) =>
        item.name.toLowerCase() === cleanName.toLowerCase() ||
        item.shortName.toLowerCase() === (cfg.universityShortName || '').trim().toLowerCase()
    )
    if (matchIndex >= 0) {
      list[matchIndex] = {
        ...list[matchIndex],
        name: cleanName,
        shortName: cfg.universityShortName || list[matchIndex].shortName,
        campusLocation: cfg.campusLocation || list[matchIndex].campusLocation,
        latitude: Number(cfg.defaultCampusLatitude) || list[matchIndex].latitude,
        longitude: Number(cfg.defaultCampusLongitude) || list[matchIndex].longitude,
        isConfiguredDefault: true,
      }
      const [matched] = list.splice(matchIndex, 1)
      list.unshift(matched)
    } else if (!isGenericPlaceholder) {
      list.unshift({
        id: 'configured-campus',
        name: cleanName,
        shortName: (cfg.universityShortName || 'CAMPUS').trim(),
        campusLocation: (cfg.campusLocation || 'Main Campus').trim(),
        latitude: Number(cfg.defaultCampusLatitude) || 30.386,
        longitude: Number(cfg.defaultCampusLongitude) || 77.941,
        isConfiguredDefault: true,
      })
    }
  }

  return list
}

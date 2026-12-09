import React, { createContext, useContext, useLayoutEffect, useState } from 'react'

export type UiThemeName = 'Emerald Breeze' | 'Indigo Glass' | 'Ocean Light' | 'Sunset Amber'

export interface UiThemeConfig {
  id: 'emerald' | 'indigo' | 'ocean' | 'amber'
  name: UiThemeName
  desc: string
  swatchClass: string
  primary: string
  mid: string
  dark: string
  light: string
  border: string
  rgb: string
  secondaryRgb: string
  bodyBg: string
}

export const UI_THEMES: UiThemeConfig[] = [
  {
    id: 'emerald',
    name: 'Emerald Breeze',
    desc: 'Fresh • Professional',
    swatchClass: 'bg-emerald-500',
    primary: '#10B981',
    mid: '#059669',
    dark: '#047857',
    light: '#ECFDF5',
    border: '#A7F3D0',
    rgb: '16, 185, 129',
    secondaryRgb: '118, 85, 232',
    bodyBg: '#EEF3F9',
  },
  {
    id: 'indigo',
    name: 'Indigo Glass',
    desc: 'Modern • Futuristic',
    swatchClass: 'bg-indigo-600',
    primary: '#6366F1',
    mid: '#4F46E5',
    dark: '#4338CA',
    light: '#EEF2FF',
    border: '#C7D2FE',
    rgb: '99, 102, 241',
    secondaryRgb: '139, 92, 246',
    bodyBg: '#EEF0FA',
  },
  {
    id: 'ocean',
    name: 'Ocean Light',
    desc: 'Calm • Clean',
    swatchClass: 'bg-blue-500',
    primary: '#3B82F6',
    mid: '#2563EB',
    dark: '#1D4ED8',
    light: '#EFF6FF',
    border: '#BFDBFE',
    rgb: '59, 130, 246',
    secondaryRgb: '14, 165, 233',
    bodyBg: '#ECF4FC',
  },
  {
    id: 'amber',
    name: 'Sunset Amber',
    desc: 'Vibrant • Friendly',
    swatchClass: 'bg-amber-500',
    primary: '#F59E0B',
    mid: '#D97706',
    dark: '#B45309',
    light: '#FFFBEB',
    border: '#FDE68A',
    rgb: '245, 158, 11',
    secondaryRgb: '249, 115, 22',
    bodyBg: '#FAF4EB',
  },
]

const STORAGE_KEY = 'unis_ui_theme'

function resolveTheme(name: string | null | undefined): UiThemeConfig {
  return UI_THEMES.find((t) => t.name === name || t.id === name) || UI_THEMES[0]
}

function readStoredTheme(): UiThemeName {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return resolveTheme(saved).name
  } catch {
    return 'Emerald Breeze'
  }
}

export function applyUiThemeToDocument(themeName: UiThemeName) {
  if (typeof document === 'undefined') return
  const cfg = resolveTheme(themeName)
  const root = document.documentElement
  root.setAttribute('data-theme', cfg.id)
  root.style.setProperty('--primary-emerald', cfg.primary)
  root.style.setProperty('--dark-emerald', cfg.dark)
  root.style.setProperty('--accent-primary', cfg.primary)
  root.style.setProperty('--accent-mid', cfg.mid)
  root.style.setProperty('--accent-dark', cfg.dark)
  root.style.setProperty('--accent-light', cfg.light)
  root.style.setProperty('--accent-border', cfg.border)
  root.style.setProperty('--accent-rgb', cfg.rgb)
  root.style.setProperty('--accent-secondary-rgb', cfg.secondaryRgb)
  root.style.setProperty('--body-bg', cfg.bodyBg)
}

interface ThemeContextValue {
  theme: UiThemeName
  activeThemeConfig: UiThemeConfig
  themes: UiThemeConfig[]
  setTheme: (name: UiThemeName) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'Emerald Breeze',
  activeThemeConfig: UI_THEMES[0],
  themes: UI_THEMES,
  setTheme: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<UiThemeName>(() => readStoredTheme())

  useLayoutEffect(() => {
    applyUiThemeToDocument(theme)
  }, [theme])

  const setTheme = (name: UiThemeName) => {
    const resolved = resolveTheme(name)
    setThemeState(resolved.name)
    applyUiThemeToDocument(resolved.name)
    try {
      window.localStorage.setItem(STORAGE_KEY, resolved.name)
    } catch {
      // ignore storage failures
    }
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        activeThemeConfig: resolveTheme(theme),
        themes: UI_THEMES,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}

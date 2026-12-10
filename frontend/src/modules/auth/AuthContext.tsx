import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { authApi, getStoredAuthToken, clearStoredAuthSession } from '../../services/api'
import { disconnectAttendanceSocket } from '../../services/socket'

export type UserRole = 'admin' | 'faculty' | 'student' | 'employee' | 'guardian' | 'parent'

export interface AuthUser {
  id: string
  _id?: string
  erpId: string
  email: string
  name: string
  role: UserRole
  universityName?: string
  universityShortName?: string
  department?: string
  semester?: number
  phone?: string
  status?: string
  profileImage?: string
  avatarUrl?: string
  designation?: string
}

interface LoginOptions {
  rememberMe?: boolean
  portal?: string
}

interface AuthContextType {
  user: AuthUser | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (identifier: string, password: string, options?: LoginOptions) => Promise<AuthUser>
  loginWithGoogle: (data: {
    credential?: string
    accessToken?: string
    role?: string
    universityName?: string
    universityShortName?: string
  }) => Promise<AuthUser>
  register: (userData: any) => Promise<AuthUser>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  switchRole: (newRole: UserRole) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

function readSavedUser(): AuthUser | null {
  try {
    const saved = window.localStorage?.getItem('user') || window.sessionStorage?.getItem('user')
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

function writeAuthSession(token: string, user: AuthUser, rememberMe = true) {
  clearStoredAuthSession()
  try {
    const store = rememberMe ? window.localStorage : window.sessionStorage
    store?.setItem('token', token)
    store?.setItem('user', JSON.stringify(user))
  } catch {}
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readSavedUser())
  const [token, setToken] = useState<string | null>(() => getStoredAuthToken())
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = async () => {
    const savedToken = getStoredAuthToken()
    if (!savedToken) {
      setUser(null)
      setIsLoading(false)
      return
    }

    try {
      const res = await authApi.me()
      if (res.success && res.user) {
        setUser(res.user)
        let remember = true
        try {
          if (!window.localStorage?.getItem('token') && window.sessionStorage?.getItem('token')) {
            remember = false
          }
        } catch {}
        writeAuthSession(savedToken, res.user, remember)
      }
    } catch (_err) {
      clearStoredAuthSession()
      setUser(null)
      setToken(null)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    refreshUser()

    const handleUnauthorized = () => {
      setUser(null)
      setToken(null)
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized)
  }, [])

  const login = async (identifier: string, password: string, options: LoginOptions = {}): Promise<AuthUser> => {
    const res = await authApi.login({
      identifier,
      password,
      portal: options.portal && options.portal !== 'all' ? options.portal : undefined,
    })
    if (res.token && res.user) {
      writeAuthSession(res.token, res.user, options.rememberMe ?? true)
      setToken(res.token)
      setUser(res.user)
      return res.user
    }
    throw new Error(res.message || 'Login failed')
  }

  const loginWithGoogle = async (data: {
    credential?: string
    accessToken?: string
    role?: string
    universityName?: string
    universityShortName?: string
  }): Promise<AuthUser> => {
    const res = await authApi.googleSignIn(data)
    if (res.token && res.user) {
      writeAuthSession(res.token, res.user, true)
      setToken(res.token)
      setUser(res.user)
      return res.user
    }
    throw new Error(res.message || 'Google sign-in failed')
  }

  const register = async (userData: any): Promise<AuthUser> => {
    const res = await authApi.register(userData)
    if (res.token && res.user) {
      writeAuthSession(res.token, res.user, true)
      setToken(res.token)
      setUser(res.user)
      return res.user
    }
    throw new Error(res.message || 'Registration failed')
  }

  const logout = async () => {
    try {
      await authApi.logout()
    } catch (_e) {}
    disconnectAttendanceSocket()
    clearStoredAuthSession()
    setUser(null)
    setToken(null)
  }

  const switchRole = (newRole: UserRole) => {
    if (!user) return
    const updated = { ...user, role: newRole }
    setUser(updated)
    try {
      if (window.localStorage?.getItem('token')) {
        window.localStorage.setItem('user', JSON.stringify(updated))
      } else if (window.sessionStorage?.getItem('token')) {
        window.sessionStorage.setItem('user', JSON.stringify(updated))
      }
    } catch {}
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user,
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        switchRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useOptionalAuth() {
  return useContext(AuthContext)
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

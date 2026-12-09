import { useState, useEffect } from 'react'
import { Loader2, Info } from 'lucide-react'
import { useAuth, type AuthUser } from './AuthContext'
import { publicSystemApi } from '../../services/api'
import { useSystemConfig } from '../system/SystemConfigContext'

declare global {
  interface Window {
    google?: any
  }
}

interface GoogleSignInButtonProps {
  role?: string
  label?: string
  onSuccess: (user: AuthUser) => void
  onError: (message: string) => void
}

export function GoogleSignInButton({
  role = 'student',
  label = 'Continue with Google',
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { loginWithGoogle } = useAuth()
  const { config } = useSystemConfig()
  const [clientId, setClientId] = useState<string>(() => (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim())
  const [gsiReady, setGsiReady] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [showSetupNotice, setShowSetupNotice] = useState(false)

  useEffect(() => {
    let active = true
    if (!clientId) {
      publicSystemApi
        .getConfig()
        .then((res) => {
          const remoteId = res?.data?.googleClientId?.trim()
          if (active && remoteId) setClientId(remoteId)
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [clientId])

  useEffect(() => {
    if (!clientId) return
    if (window.google?.accounts?.oauth2) {
      setGsiReady(true)
      return
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
    if (existing) {
      existing.addEventListener('load', () => setGsiReady(true))
      return
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => setGsiReady(true)
    document.head.appendChild(script)
  }, [clientId])

  const handleGoogleClick = () => {
    onError('')
    if (!clientId) {
      setShowSetupNotice((prev) => !prev)
      return
    }
    if (!window.google?.accounts?.oauth2) {
      onError('Google Sign-In SDK is still loading or blocked. Please check network connectivity and retry.')
      return
    }

    setIsBusy(true)
    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (tokenResponse: any) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setIsBusy(false)
            onError(tokenResponse?.error_description || 'Google authentication was cancelled.')
            return
          }
          try {
            const user = await loginWithGoogle({
              accessToken: tokenResponse.access_token,
              role,
              universityName: config.universityName,
              universityShortName: config.universityShortName,
            })
            onSuccess(user)
          } catch (err: any) {
            onError(err.response?.data?.message || err.message || 'Google sign-in verification failed.')
          } finally {
            setIsBusy(false)
          }
        },
        error_callback: () => {
          setIsBusy(false)
          onError('Google sign-in popup was closed or blocked.')
        },
      })
      tokenClient.requestAccessToken()
    } catch (err: any) {
      setIsBusy(false)
      onError(err?.message || 'Unable to launch Google authentication.')
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={isBusy || (Boolean(clientId) && !gsiReady)}
        className="w-full py-2.5 px-4 rounded-xl bg-white/65 hover:bg-white/90 backdrop-blur-md border border-white/90 shadow-[0_4px_16px_-2px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center justify-center gap-2.5 text-sm font-semibold text-[#172033] transition-all duration-200 active:scale-[0.99] disabled:opacity-60"
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
        ) : (
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.02 14.03c-.25-.74-.39-1.53-.39-2.34 0-.81.14-1.6.39-2.34V6.21H1.02A11.97 11.97 0 0 0 0 11.69c0 1.94.46 3.77 1.02 5.48l4-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.21l4 3.14C6 6.94 8.75 4.75 12 4.75Z"
            />
          </svg>
        )}
        <span>{label}</span>
      </button>

      {showSetupNotice && !clientId && (
        <div className="p-3 rounded-xl bg-white/65 backdrop-blur-md border border-blue-200/80 text-[11px] text-[#172033] flex items-start gap-2">
          <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Google OAuth Client ID Required</p>
            <p className="text-[#64748B] mt-0.5 leading-relaxed">
              Add your Google Cloud Web OAuth Client ID as <code className="font-mono text-emerald-700">VITE_GOOGLE_CLIENT_ID</code> in <code className="font-mono">frontend/.env</code> and <code className="font-mono text-emerald-700">GOOGLE_CLIENT_ID</code> in <code className="font-mono">backend/.env</code> (Authorized JavaScript origin: <code className="font-mono">http://localhost:5173</code>).
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

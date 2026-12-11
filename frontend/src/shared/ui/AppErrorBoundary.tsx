import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

interface State {
  hasError: boolean
  message: string
}

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error occurred.' }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[UniS ErrorBoundary]', error, info.componentStack)
    const msg = error?.message || ''
    const isChunkError =
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|Unable to preload CSS/i.test(
        msg
      )
    if (isChunkError && typeof window !== 'undefined') {
      try {
        const lastReload = Number(window.sessionStorage.getItem('unis_chunk_reload_at') || '0')
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15000) {
          window.sessionStorage.setItem('unis_chunk_reload_at', String(Date.now()))
          window.location.reload()
          return
        }
      } catch (_e) {}
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white/80 backdrop-blur-xl border border-rose-200 p-6 text-center shadow-lg space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto text-rose-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#172033]">Something went wrong</h2>
              <p className="text-xs text-[#64748B] mt-1">{this.state.message}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reload UniS Portal
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

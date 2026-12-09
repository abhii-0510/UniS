import { BookOpen } from 'lucide-react'

export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-ai-bg flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-14 h-14 bg-gradient-to-br from-ai-primary to-ai-blue rounded-2xl flex items-center justify-center animate-pulse-soft shadow-card">
          <BookOpen className="w-7 h-7 text-white" />
        </div>
        <div className="text-ai-muted text-sm">Loading UniS…</div>
      </div>
    </div>
  )
}

import { PageHeader } from '../../shared/ui/PageHeader'
import { UniSIntelligenceCopilot } from '../../shared/ai'
import { useAuth } from '../auth/AuthContext'

export function AICopilotWorkspacePage() {
  const { user } = useAuth()
  const role = user?.role === 'employee' ? 'faculty' : user?.role || 'student'

  return (
    <div className="space-y-5">
      <PageHeader
        title="UniS Intelligence Copilot"
        subtitle={
          role === 'admin'
            ? 'Natural-language university attendance assistant grounded strictly in verified institutional analytics.'
            : role === 'faculty'
            ? 'Ask natural-language questions scoped strictly to your assigned subjects and enrolled students.'
            : 'Ask questions about your own attendance trends, projections, and subject recovery steps.'
        }
        badge="Grounded Analytics AI"
      />
      <UniSIntelligenceCopilot mode="workspace" />
    </div>
  )
}

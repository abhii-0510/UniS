import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { History } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { FormInput } from '../../shared/ui/FormInput'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { SessionCard } from '../../shared/attendance'
import { attendanceApi, subjectsApi } from '../../services/api'

export function FacultyHistoryPage() {
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [subjectId, setSubjectId] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [histRes, subRes] = await Promise.all([
        attendanceApi.getFacultyHistory({ subjectId, status, from, to }),
        subjectsApi.getMy(),
      ])
      if (histRes.success) setSessions(histRes.data)
      if (subRes.success) setSubjects(subRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load session history')
    } finally {
      setIsLoading(false)
    }
  }, [subjectId, status, from, to])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Attendance Session History"
        subtitle="Audit past lecture sessions, inspect turnout statistics, and apply authorized corrections."
        badge={`${sessions.length} Sessions`}
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SelectInput
            label="Subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            placeholder="All Subjects"
            options={subjects.map((s) => ({ value: s._id || s.id, label: `${s.code} • ${s.name}` }))}
          />
          <SelectInput
            label="Session Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: '', label: 'All States' },
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'scheduled', label: 'Scheduled' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
          <FormInput label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <FormInput label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<History className="w-8 h-8 text-slate-400" />}
          title="No sessions match these filters"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sessions.map((s) => (
            <SessionCard
              key={s._id || s.id}
              session={s}
              actionLabel="Inspect & Correct"
              onClick={() => navigate(`/faculty/sessions/${s._id || s.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { PageHeader } from '../../shared/ui/PageHeader'
import { WeeklyCalendarGrid } from '../../shared/ui/WeeklyCalendarGrid'
import { timetableApi, enrollmentsApi } from '../../services/api'

export function WeeklyTimetablePage() {
  const [entries, setEntries] = useState<any[]>([])
  const [enrollment, setEnrollment] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const [ttRes, enrRes] = await Promise.all([
          timetableApi.getMy(),
          enrollmentsApi.getMy(),
        ])
        if (ttRes.success) setEntries(ttRes.data)
        if (enrRes.success) {
          setEnrollment(enrRes.data.find((e: any) => e.status === 'active') || enrRes.data[0] || null)
        }
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load weekly timetable')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weekly Class Timetable"
        subtitle={
          enrollment
            ? `${enrollment.program?.name} • ${enrollment.semester?.name} • Section ${enrollment.section}`
            : 'Live lecture and lab schedule for your enrolled section'
        }
        badge={`${entries.length} Weekly Sessions`}
      />

      <WeeklyCalendarGrid
        entries={entries}
        isLoading={isLoading}
        emptyText="No classes scheduled"
      />
    </div>
  )
}

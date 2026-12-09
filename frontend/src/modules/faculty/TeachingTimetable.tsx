import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { PageHeader } from '../../shared/ui/PageHeader'
import { WeeklyCalendarGrid } from '../../shared/ui/WeeklyCalendarGrid'
import { timetableApi } from '../../services/api'

export function TeachingTimetable() {
  const [entries, setEntries] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const res = await timetableApi.getMy()
        if (res.success) setEntries(res.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load teaching timetable')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Teaching Timetable"
        subtitle="Weekly schedule synchronized directly from the Master University Timetable."
        badge={`${entries.length} Weekly Sessions`}
      />

      <WeeklyCalendarGrid
        entries={entries}
        isLoading={isLoading}
        emptyText="No teaching slots"
      />
    </div>
  )
}

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Download, Award } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SearchInput } from '../../shared/ui/SearchInput'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { UserAvatar } from '../../shared/ui/UserAvatar'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { reportsApi } from '../../services/api'

export function FacultyStudents() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [students, setStudents] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await reportsApi.getAttendance({ limit: 100 })
        if (res.success) setStudents(res.data?.studentComparison?.items || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load enrolled class students')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  const filtered = students.filter(
    (s) =>
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.erpId?.toLowerCase().includes(search.toLowerCase()) ||
      s.section?.toLowerCase().includes(search.toLowerCase())
  )

  const handleExportCsv = () => {
    const header = 'StudentName,ERP_ID,Program,Section,Attended,Conducted,Attendance%,Eligibility\n'
    const rows = filtered.map(
      (s) =>
        `"${s.name}","${s.erpId}","${s.programCode}","${s.section}",${s.attended},${s.conducted},${s.attendancePercentage ?? 'N/A'},"${s.eligibilityStatus}"`
    )
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `unis_faculty_roster_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Class roster CSV exported')
  }

  if (isLoading) return <LoadingSkeleton rows={5} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Roster & Attendance"
        subtitle="Verified enrolled student directory across your assigned classes and sections."
        badge={`${filtered.length} Students`}
        actions={
          <SecondaryButton size="sm" onClick={handleExportCsv} icon={<Download className="w-3.5 h-3.5" />}>
            Export Roster CSV
          </SecondaryButton>
        }
      />

      <GlassCard className="p-4">
        <SearchInput
          placeholder="Filter students by name, ERP ID, or section..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
        />
      </GlassCard>

      <GlassCard className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] uppercase">
              <tr>
                <th className="px-5 py-3.5">Student</th>
                <th className="px-5 py-3.5">ERP ID</th>
                <th className="px-5 py-3.5">Section</th>
                <th className="px-5 py-3.5">Attended / Cond</th>
                <th className="px-5 py-3.5">Attendance Rate</th>
                <th className="px-5 py-3.5">Standing</th>
                <th className="px-5 py-3.5">Report Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#64748B]">
                    No enrolled students found matching your query.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.studentId} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 font-bold text-[#172033] flex items-center gap-3">
                      <UserAvatar name={s.name} size="sm" />
                      <span>{s.name}</span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-emerald-800 font-semibold">{s.erpId}</td>
                    <td className="px-5 py-3.5 text-slate-600">{s.programCode} • {s.section}</td>
                    <td className="px-5 py-3.5 font-medium text-slate-700">{s.attended} / {s.conducted}</td>
                    <td className="px-5 py-3.5 font-extrabold text-sm">
                      <span className={(s.attendancePercentage ?? 100) < 75 ? 'text-rose-600' : 'text-emerald-600'}>
                        {s.attendancePercentage !== null ? `${s.attendancePercentage}%` : 'No Data'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        status={s.eligibilityStatus}
                        variant={s.eligibilityTone === 'emerald' ? 'active' : 'suspended'}
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => navigate(`/faculty/student-report-card/${s.studentId}`)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        <Award className="w-3.5 h-3.5" /> Open Card
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  )
}

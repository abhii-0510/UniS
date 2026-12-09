import { useState } from 'react'
import { Edit2, UserCheck } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { SearchInput } from '../ui/SearchInput'
import { SelectInput } from '../ui/SelectInput'
import { AttendanceStatusBadge } from './AttendanceStatusBadge'
import { RiskFlag } from './RiskFlag'

export interface LiveAttendanceTableProps {
  records: any[]
  roster?: any[]
  onCorrect?: (record: any) => void
  onManualMark?: (student: any) => void
}

export function LiveAttendanceTable({
  records,
  roster = [],
  onCorrect,
  onManualMark,
}: LiveAttendanceTableProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Merge recorded students + unmarked roster students
  const recordByStudentId = new Map<string, any>()
  for (const r of records) {
    const sid = r.studentId?._id || r.studentId?.id || r.studentId
    recordByStudentId.set(String(sid), r)
  }

  const combinedRows: any[] = [...records]
  for (const stu of roster) {
    const sid = stu._id || stu.id
    if (!recordByStudentId.has(String(sid))) {
      combinedRows.push({
        _id: `unmarked-${sid}`,
        isUnmarked: true,
        studentId: stu,
        status: 'pending',
        markedAt: null,
        distanceFromClassroom: null,
        verificationStatus: 'normal',
        riskFlags: [],
      })
    }
  }

  const filtered = combinedRows.filter((row) => {
    const stuName = (row.studentId?.name || '').toLowerCase()
    const erp = (row.studentId?.erpId || '').toLowerCase()
    const matchSearch = !search || stuName.includes(search.toLowerCase()) || erp.includes(search.toLowerCase())
    const matchStatus =
      !statusFilter ||
      (statusFilter === 'suspicious'
        ? row.verificationStatus === 'suspicious' || row.verificationStatus === 'needs_review'
        : row.status === statusFilter)
    return matchSearch && matchStatus
  })

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172033]">Live Student Attendance Roster</h3>
          <p className="text-xs text-[#64748B]">
            Real-time check-ins, server-verified distances, risk signals &amp; manual overrides
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:w-96">
          <SearchInput
            placeholder="Search student or ERP ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'present', label: 'Present' },
              { value: 'late', label: 'Late' },
              { value: 'absent', label: 'Absent' },
              { value: 'excused', label: 'Excused' },
              { value: 'pending', label: 'Unmarked' },
              { value: 'suspicious', label: 'Flagged / Review' },
            ]}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">ERP ID</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Server Proximity</th>
              <th className="px-4 py-3">Integrity</th>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">
                  No student attendance entries match current filters.
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-bold text-[#172033]">
                    {row.studentId?.name || 'Student'}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-emerald-800">
                    {row.studentId?.erpId || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <AttendanceStatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3 text-[#64748B] font-mono">
                    {row.distanceFromClassroom !== null && row.distanceFromClassroom !== undefined
                      ? `${row.distanceFromClassroom}m (±${row.gpsAccuracy || 0}m)`
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <RiskFlag
                      status={row.verificationStatus}
                      flags={row.riskFlags}
                      score={row.riskScore}
                    />
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">
                    {row.markedAt
                      ? new Date(row.markedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.isUnmarked ? (
                      onManualMark && (
                        <button
                          onClick={() => onManualMark(row.studentId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold"
                        >
                          <UserCheck className="w-3 h-3" /> Mark
                        </button>
                      )
                    ) : (
                      onCorrect && (
                        <button
                          onClick={() => onCorrect(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold"
                        >
                          <Edit2 className="w-3 h-3" /> Correct
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </GlassCard>
  )
}

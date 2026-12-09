import { useState } from 'react'
import { GlassCard } from '../ui/GlassCard'
import { Pagination } from '../ui/Pagination'
import { AttendanceStatusBadge } from './AttendanceStatusBadge'
import { RiskFlag } from './RiskFlag'

export function AttendanceHistoryTable({ records, showStudent = false }: { records: any[]; showStudent?: boolean }) {
  const [page, setPage] = useState(1)
  const limit = 10
  const totalPages = Math.max(1, Math.ceil(records.length / limit))
  const sliced = records.slice((page - 1) * limit, page * limit)

  return (
    <GlassCard className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/90 text-[#64748B] uppercase font-semibold border-b border-slate-100">
            <tr>
              <th className="px-4 py-3">Date &amp; Time</th>
              {showStudent && <th className="px-4 py-3">Student</th>}
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Session / Room</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Server Distance</th>
              <th className="px-4 py-3">Integrity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sliced.length === 0 ? (
              <tr>
                <td colSpan={showStudent ? 7 : 6} className="px-4 py-10 text-center text-[#64748B]">
                  No attendance history records found.
                </td>
              </tr>
            ) : (
              sliced.map((r) => (
                <tr key={r._id || r.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-medium text-[#172033]">
                    <div>{new Date(r.markedAt).toLocaleDateString()}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {new Date(r.markedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>
                  {showStudent && (
                    <td className="px-4 py-3 font-bold text-[#172033]">
                      {r.studentId?.name} ({r.studentId?.erpId})
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <span className="font-mono font-bold text-emerald-700 mr-1.5">{r.subjectId?.code}</span>
                    <span className="font-semibold text-[#172033]">{r.subjectId?.name}</span>
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">
                    <div className="font-mono text-[11px]">{r.sessionId?.sessionCode}</div>
                    <div>Section {r.sessionId?.section}</div>
                  </td>
                  <td className="px-4 py-3">
                    <AttendanceStatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3 font-mono text-[#64748B]">
                    {r.distanceFromClassroom !== null && r.distanceFromClassroom !== undefined
                      ? `${r.distanceFromClassroom}m`
                      : 'Manual'}
                  </td>
                  <td className="px-4 py-3">
                    <RiskFlag status={r.verificationStatus} flags={r.riskFlags} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {records.length > limit && (
        <div className="p-3 border-t border-slate-100 bg-white/60">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={records.length}
            itemsPerPage={limit}
            onPageChange={setPage}
          />
        </div>
      )}
    </GlassCard>
  )
}

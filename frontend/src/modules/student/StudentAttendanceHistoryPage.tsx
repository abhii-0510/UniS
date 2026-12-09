import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { History, FileEdit } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { AttendanceSummary, AttendanceHistoryTable } from '../../shared/attendance'
import { attendanceApi, correctionRequestsApi } from '../../services/api'

export function StudentAttendanceHistoryPage() {
  const [summary, setSummary] = useState<any>(null)
  const [records, setRecords] = useState<any[]>([])
  const [requests, setRequests] = useState<any[]>([])
  const [reqSessionId, setReqSessionId] = useState('')
  const [reqStatus, setReqStatus] = useState<'present' | 'late' | 'excused'>('present')
  const [reqReason, setReqReason] = useState('')
  const [submittingReq, setSubmittingReq] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const [subjectId, setSubjectId] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [sumRes, recRes, reqRes] = await Promise.all([
        attendanceApi.getMySummary(),
        attendanceApi.getMyRecords({ subjectId, status, from, to }),
        correctionRequestsApi.list(),
      ])
      if (sumRes.success) setSummary(sumRes.data)
      if (recRes.success) {
        setRecords(recRes.data)
        if (!reqSessionId && recRes.data?.length > 0) {
          const firstSess = recRes.data[0].sessionId
          setReqSessionId(typeof firstSess === 'object' ? firstSess._id || firstSess.id : firstSess)
        }
      }
      if (reqRes.success) setRequests(reqRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load attendance history')
    } finally {
      setIsLoading(false)
    }
  }, [subjectId, status, from, to])

  useEffect(() => {
    loadData()
  }, [loadData])

  if (isLoading && !summary) return <LoadingSkeleton rows={6} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance History"
        subtitle="Personal check-in records, subject percentages, late flags, and standing."
        badge={`${records.length} Records`}
      />

      <AttendanceSummary summary={summary} />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SelectInput
            label="Subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            placeholder="All Subjects"
            options={(summary?.subjects || []).map((s: any) => ({
              value: s.subjectId,
              label: `${s.code} • ${s.name}`,
            }))}
          />
          <SelectInput
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'present', label: 'Present' },
              { value: 'late', label: 'Late' },
              { value: 'absent', label: 'Absent' },
              { value: 'excused', label: 'Excused' },
            ]}
          />
          <FormInput label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <FormInput label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </GlassCard>

      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#172033]">
          <History className="w-4 h-4 text-emerald-600" /> Verified Attendance Ledger
        </div>
        <AttendanceHistoryTable records={records} />
      </div>

      {/* Attendance Correction Request Section */}
      <GlassCard className="p-5 space-y-4">
        <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
          <FileEdit className="w-4 h-4 text-[#7655E8]" /> Submit Attendance Correction Request
        </h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!reqSessionId || !reqReason.trim()) {
              toast.error('Select a session and provide a documented reason.')
              return
            }
            setSubmittingReq(true)
            try {
              const res = await correctionRequestsApi.submit({
                sessionId: reqSessionId,
                requestedStatus: reqStatus,
                reason: reqReason.trim(),
              })
              if (res.success) {
                toast.success('Correction request submitted and faculty notified in real time')
                setReqReason('')
                loadData()
              }
            } catch (err: any) {
              toast.error(err.response?.data?.message || 'Submission failed')
            } finally {
              setSubmittingReq(false)
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <select
            value={reqSessionId}
            onChange={(e) => setReqSessionId(e.target.value)}
            className="py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
          >
            <option value="">Select Session...</option>
            {records.map((r) => {
              const sObj = r.sessionId
              const sid = typeof sObj === 'object' ? sObj._id || sObj.id : sObj
              const code = typeof sObj === 'object' ? sObj.sessionCode : sid
              return (
                <option key={r._id || r.id} value={sid}>
                  {code} ({r.status})
                </option>
              )
            })}
          </select>

          <select
            value={reqStatus}
            onChange={(e) => setReqStatus(e.target.value as any)}
            className="py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
          >
            <option value="present">Request Present</option>
            <option value="late">Request Late</option>
            <option value="excused">Request Excused</option>
          </select>

          <input
            type="text"
            placeholder="Reason (e.g. Official university duty / GPS drop)"
            value={reqReason}
            onChange={(e) => setReqReason(e.target.value)}
            className="py-2 px-3 rounded-xl bg-white border border-slate-200"
          />

          <PrimaryButton type="submit" size="sm" variant="violet" isLoading={submittingReq}>
            Submit Request
          </PrimaryButton>
        </form>

        {requests.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="font-bold text-[#64748B]">My Correction Requests</div>
            {requests.map((cr) => (
              <div key={cr.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                <span>
                  <strong>{cr.sessionCode}</strong> → {cr.requestedStatus} ({cr.reason})
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  cr.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : cr.status === 'rejected'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {cr.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  )
}

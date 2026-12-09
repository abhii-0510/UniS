import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Award,
  Download,
  Printer,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  BookOpen,
  Info,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { reportsApi } from '../../services/api'
import { useAuth } from '../auth/AuthContext'

export function StudentReportCardPage() {
  const { user } = useAuth()
  const { studentId: paramStudentId } = useParams()
  const targetStudentId = paramStudentId || user?.id || (user as any)?._id || ''

  const [card, setCard] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [exporting, setExporting] = useState<string | null>(null)

  useEffect(() => {
    if (!targetStudentId) return
    async function load() {
      setIsLoading(true)
      try {
        const res = await reportsApi.getStudentReportCard(targetStudentId)
        if (res.success) setCard(res.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Unable to load student report card')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [targetStudentId])

  const exportCard = async (fmt: 'pdf' | 'xlsx' | 'html') => {
    setExporting(fmt)
    try {
      const genRes = await reportsApi.exportReport({
        scope: 'report_card',
        format: fmt,
        studentId: targetStudentId,
      })
      if (genRes.success && genRes.data) {
        const repId = genRes.data.reportCode || genRes.data._id
        const blob = await reportsApi.downloadReportBlob(repId, fmt)
        const url = URL.createObjectURL(blob)
        if (fmt === 'html') {
          window.open(url, '_blank', 'noopener')
        } else {
          const a = document.createElement('a')
          a.href = url
          a.download = `unis_report_card_${card?.student?.erpId || repId}.${fmt}`
          a.click()
        }
        setTimeout(() => URL.revokeObjectURL(url), 4000)
        toast.success(`Report Card ${fmt.toUpperCase()} ready`)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Report Card export failed')
    } finally {
      setExporting(null)
    }
  }

  if (isLoading) return <LoadingSkeleton rows={6} />
  if (!card) {
    return (
      <GlassCard className="p-8 text-center text-sm text-[#64748B]">
        Student report card data is unavailable or outside your authorization scope.
      </GlassCard>
    )
  }

  const s = card.student || {}
  const sm = card.summary || {}
  const risk = card.riskAssessment || {}

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Attendance Performance Report Card"
        subtitle={`${card.universityName} • Official Verified Attendance Statement`}
        badge={s.erpId}
        actions={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton size="sm" isLoading={exporting === 'html'} onClick={() => exportCard('html')} icon={<Printer className="w-3.5 h-3.5" />}>
              Print HTML
            </SecondaryButton>
            <SecondaryButton size="sm" isLoading={exporting === 'xlsx'} onClick={() => exportCard('xlsx')}>
              Excel
            </SecondaryButton>
            <PrimaryButton size="sm" isLoading={exporting === 'pdf'} onClick={() => exportCard('pdf')} icon={<Download className="w-3.5 h-3.5" />}>
              Download PDF
            </PrimaryButton>
          </div>
        }
      />

      {/* Profile Identity Header Card */}
      <GlassCard className="p-6 bg-gradient-to-r from-emerald-50/90 via-white/80 to-violet-50/70 border-emerald-200/70">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-[#172033]">{s.name}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800">
                {s.erpId}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  sm.eligibilityTone === 'emerald'
                    ? 'bg-emerald-600 text-white'
                    : sm.eligibilityTone === 'amber'
                    ? 'bg-amber-500 text-white'
                    : sm.eligibilityTone === 'rose'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {sm.eligibilityStatus}
              </span>
            </div>
            <p className="text-xs text-[#64748B]">
              {s.department} • {s.program} • Semester {s.semester} • Section {s.section}
            </p>
            <p className="text-[11px] text-[#64748B]">{s.email}</p>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">Verified Attendance</p>
              <p className="text-3xl font-extrabold text-emerald-700">
                {sm.overallPercentage !== null ? `${sm.overallPercentage}%` : 'No Data'}
              </p>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Classes Conducted" value={sm.conductedClasses || 0} icon={BookOpen} color="blue" />
        <StatCard title="Classes Attended" value={sm.attendedClasses || 0} icon={CheckCircle2} color="emerald" subtitle={`${sm.lateCount || 0} late check-ins`} />
        <StatCard title="Classes Missed" value={sm.missedClasses || 0} icon={AlertTriangle} color="rose" subtitle={`Threshold: ${sm.requiredThreshold}%`} />
        <StatCard title="AI Risk Indicator" value={risk.riskCategory || 'LOW'} icon={Sparkles} color="violet" subtitle={`Score: ${risk.riskScore ?? 0}/100`} />
      </div>

      {/* Explicit Exam Separation Banner */}
      <div className="p-4 rounded-2xl bg-violet-50/80 border border-violet-200 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#7655E8] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#172033]">
          <p className="font-bold text-[#7655E8]">Academic Examination Marks Notice</p>
          <p className="mt-0.5 text-[#475569]">{card.academicExaminationNotice}</p>
        </div>
      </div>

      {/* Enrolled Subjects Breakdown Table */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <Award className="w-4 h-4 text-emerald-600" /> Enrolled Subjects — Verified Attendance Ledger
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Subject Name</th>
                <th className="px-3 py-2.5">Conducted</th>
                <th className="px-3 py-2.5">Attended</th>
                <th className="px-3 py-2.5">Missed</th>
                <th className="px-3 py-2.5">Late</th>
                <th className="px-3 py-2.5">Attendance %</th>
                <th className="px-3 py-2.5">Standing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(card.subjects || []).map((sub: any) => (
                <tr key={sub.subjectId}>
                  <td className="px-3 py-2.5 font-mono font-bold text-emerald-700">{sub.code}</td>
                  <td className="px-3 py-2.5 font-bold text-[#172033]">{sub.name}</td>
                  <td className="px-3 py-2.5">{sub.conducted}</td>
                  <td className="px-3 py-2.5 font-semibold text-emerald-700">{sub.attended}</td>
                  <td className="px-3 py-2.5 text-rose-700">{sub.missed}</td>
                  <td className="px-3 py-2.5 text-amber-700">{sub.late}</td>
                  <td className="px-3 py-2.5 font-extrabold">
                    {sub.percentage !== null ? `${sub.percentage}%` : 'No Sessions'}
                  </td>
                  <td className="px-3 py-2.5">
                    {sub.shortageWarning ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                        Shortage Warning
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                        Satisfactory
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Trend Chart + Risk Factors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-5">
          <h3 className="text-sm font-bold text-[#172033] mb-3">Monthly Attendance Trend</h3>
          {(card.monthlyTrend || []).length === 0 ? (
            <p className="text-xs text-[#64748B] py-10 text-center">No monthly attendance history available yet.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={card.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="percentage" stroke="#10B981" fill="#10B98133" strokeWidth={2.5} name="Attendance %" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7655E8]" /> Explainable Risk Indicators ({risk.modelVersion})
          </h3>
          {(risk.contributingFactors || []).length === 0 ? (
            <p className="text-xs text-[#64748B]">Attendance indicators remain healthy with no active risk flags.</p>
          ) : (
            <ul className="space-y-1.5 text-xs text-[#172033]">
              {risk.contributingFactors.map((f: any, idx: number) => (
                <li key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <strong>{f.label || f}:</strong> {f.detail || ''}
                </li>
              ))}
            </ul>
          )}
          {(risk.recommendedActions || []).length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[11px] font-bold uppercase text-[#64748B] mb-1">Recommended Next Steps</p>
              <ul className="list-disc pl-4 text-xs text-[#475569] space-y-1">
                {risk.recommendedActions.map((act: string, i: number) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}

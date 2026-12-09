import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Activity, Sparkles, Info, AlertCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { LoadingSkeleton } from '../../shared/ui/States'
import { aiApi, analyticsApi } from '../../services/api'

export function AbsenteeismPatternsPage() {
  const [patterns, setPatterns] = useState<any[]>([])
  const [disclaimer, setDisclaimer] = useState('')
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [severityFilter, setSeverityFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [patRes, recRes] = await Promise.all([
          analyticsApi.getAbsenteeismPatterns({}),
          aiApi.getRecommendations({}),
        ])
        if (patRes.success) {
          setPatterns(patRes.data || [])
          setDisclaimer(patRes.disclaimer || '')
        }
        if (recRes.success) setRecommendations(recRes.data || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load patterns and recommendations')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const visiblePatterns = patterns.filter(
    (p) => severityFilter === 'ALL' || p.severity === severityFilter
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Absenteeism Pattern Detection & Smart Recommendations"
        subtitle="Statistical observation of repeated absence streaks, weekday concentrations, late arrivals, and data-backed intervention recommendations."
        badge="Statistical Analyzer"
      />

      {disclaimer && (
        <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-blue-700 flex-shrink-0" />
          <span>{disclaimer}</span>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <div className="space-y-6">
          <GlassCard className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#7655E8]" /> Detected Attendance Patterns ({visiblePatterns.length})
              </h3>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="py-1.5 px-3 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
              >
                <option value="ALL">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </select>
            </div>

            {visiblePatterns.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                No absenteeism patterns detected matching this criteria.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                    <tr>
                      <th className="px-3 py-2.5">Student</th>
                      <th className="px-3 py-2.5">Subject / Scope</th>
                      <th className="px-3 py-2.5">Detected Pattern</th>
                      <th className="px-3 py-2.5">Frequency</th>
                      <th className="px-3 py-2.5">Period</th>
                      <th className="px-3 py-2.5">Severity</th>
                      <th className="px-3 py-2.5">Suggested Review Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visiblePatterns.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-3 font-bold text-[#172033]">
                          {p.studentName}
                          <div className="text-[10px] font-mono text-[#64748B]">{p.erpId} • {p.section}</div>
                        </td>
                        <td className="px-3 py-3">{p.subjectName}</td>
                        <td className="px-3 py-3 font-semibold text-[#172033]">{p.detectedPattern}</td>
                        <td className="px-3 py-3">{p.frequency}</td>
                        <td className="px-3 py-3 text-[11px] text-[#64748B]">{p.timePeriod}</td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            p.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : p.severity === 'high'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {p.severity}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-[#64748B]">{p.suggestedReviewAction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5 space-y-4 border-violet-200/80">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7655E8]" /> Data-Backed Intervention Recommendations ({recommendations.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {recommendations.map((rec) => (
                <div key={rec.id} className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#172033] flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-[#7655E8]" /> {rec.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-[#64748B]">
                      {rec.category}
                    </span>
                  </div>
                  <p className="text-[#64748B]">{rec.description}</p>
                  <div className="text-[11px] text-slate-500">
                    <strong>Verified Reason:</strong> {rec.reason}
                  </div>
                  <div className="text-emerald-800 font-semibold pt-1">
                    → {rec.recommendation}
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}

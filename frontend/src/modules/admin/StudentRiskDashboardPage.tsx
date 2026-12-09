import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { ShieldAlert, Play, Sliders, History, Info, ChevronRight } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { RiskCategoryBadge, ScenarioCalculatorCard } from '../../shared/ai'
import { aiApi, analyticsApi } from '../../services/api'

export function StudentRiskDashboardPage() {
  const [students, setStudents] = useState<any[]>([])
  const [distribution, setDistribution] = useState<any>(null)
  const [thresholds, setThresholds] = useState<any>(null)
  const [riskFilter, setRiskFilter] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [selectedStudent, setSelectedStudent] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [showThresholds, setShowThresholds] = useState(false)
  const [reqThreshInput, setReqThreshInput] = useState('75')
  const [loading, setLoading] = useState(true)
  const [runningBatch, setRunningBatch] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const [riskRes, histRes] = await Promise.all([
        aiApi.getRiskStudents({ riskLevel: riskFilter === 'ALL' ? undefined : riskFilter }),
        aiApi.getPredictionHistory({ limit: 15 }),
      ])
      if (riskRes.success) {
        setStudents(riskRes.data || [])
        setDistribution(riskRes.distribution)
        setThresholds(riskRes.thresholds)
        if (riskRes.thresholds?.requiredPercentage) {
          setReqThreshInput(String(riskRes.thresholds.requiredPercentage))
        }
        if (!selectedStudent && riskRes.data?.length > 0) {
          setSelectedStudent(riskRes.data[0])
        }
      }
      if (histRes.success) setHistory(histRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load student risk predictions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [riskFilter])

  const handleBatchPredict = async () => {
    setRunningBatch(true)
    try {
      const res = await aiApi.runBatchPredict({})
      if (res.success) {
        toast.success(`Evaluated & saved ${res.data.generatedCount} student prediction snapshots`)
        loadData()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Prediction run failed')
    } finally {
      setRunningBatch(false)
    }
  }

  const handleUpdateThreshold = async () => {
    try {
      const num = Number(reqThreshInput)
      const res = await analyticsApi.updateThresholds({
        requiredPercentage: num,
        criticalPercentage: num,
        highRiskPercentage: Math.min(95, num + 3),
        moderateBufferPercentage: Math.min(98, num + 8),
      })
      if (res.success) {
        toast.success(`Updated institutional mandate threshold to ${num}%`)
        setShowThresholds(false)
        loadData()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update threshold')
    }
  }

  const filtered = students.filter(
    (s) =>
      !search.trim() ||
      s.studentName.toLowerCase().includes(search.toLowerCase()) ||
      s.erpId.toLowerCase().includes(search.toLowerCase()) ||
      s.section.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Attendance Risk & Prediction Engine"
        subtitle="Transparent rule-based classification, explainable factors, institutional thresholds, and per-student semester forecasting."
        badge={thresholds ? `Threshold: ${thresholds.requiredPercentage}%` : 'baseline-rule-v1.0'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton size="sm" onClick={() => setShowThresholds(!showThresholds)} icon={<Sliders className="w-3.5 h-3.5" />}>
              Configure Thresholds
            </SecondaryButton>
            <PrimaryButton size="sm" variant="violet" isLoading={runningBatch} onClick={handleBatchPredict} icon={<Play className="w-3.5 h-3.5" />}>
              Run &amp; Snapshot Predictions
            </PrimaryButton>
          </div>
        }
      />

      {/* Ethical Priority Disclaimer */}
      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900 flex items-center gap-2">
        <Info className="w-4 h-4 text-amber-700 flex-shrink-0" />
        <span>
          <strong>Responsible AI Notice:</strong> Risk scores are support prioritization signals computed solely from recorded attendance history and never use demographic attributes or constitute automatic disciplinary decisions.
        </span>
      </div>

      {showThresholds && (
        <GlassCard className="p-4 flex flex-wrap items-end gap-4 border-violet-200">
          <div>
            <label className="block text-xs font-bold text-[#172033] mb-1">
              Required Minimum Attendance (%)
            </label>
            <input
              type="number"
              min={40}
              max={95}
              value={reqThreshInput}
              onChange={(e) => setReqThreshInput(e.target.value)}
              className="py-1.5 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold"
            />
          </div>
          <PrimaryButton size="sm" onClick={handleUpdateThreshold}>
            Save &amp; Audit Threshold
          </PrimaryButton>
        </GlassCard>
      )}

      {/* Distribution Summary Strip */}
      {distribution && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(['LOW', 'MODERATE', 'HIGH', 'CRITICAL'] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setRiskFilter(riskFilter === lvl ? 'ALL' : lvl)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                riskFilter === lvl ? 'bg-violet-50 border-violet-300 shadow-xs' : 'bg-white/75 border-slate-200/80'
              }`}
            >
              <div className="text-[11px] font-bold text-[#64748B]">{lvl} RISK</div>
              <div className="text-2xl font-extrabold text-[#172033] mt-0.5">{distribution[lvl] ?? 0}</div>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Risk Table */}
        <GlassCard className="lg:col-span-6 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#7655E8]" /> Classified Students ({filtered.length})
            </h3>
            <input
              type="text"
              placeholder="Search name, ERP ID, section..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="py-1.5 px-3 rounded-full bg-white border border-slate-200 text-xs"
            />
          </div>

          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : filtered.length === 0 ? (
            <p className="text-xs text-[#64748B] py-6 text-center">No students match the selected risk filter.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filtered.map((stu) => {
                const isSelected = selectedStudent?.studentId === stu.studentId
                return (
                  <button
                    key={stu.studentId}
                    onClick={() => setSelectedStudent(stu)}
                    className={`w-full text-left p-3 rounded-xl transition-colors flex items-center justify-between gap-2 ${
                      isSelected ? 'bg-violet-50/90 border border-violet-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-[#172033]">
                        {stu.studentName} <span className="font-mono text-[#64748B]">({stu.erpId})</span>
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {stu.departmentName} • {stu.section} • Actual:{' '}
                        <strong>{stu.currentAttendance !== null ? `${stu.currentAttendance}%` : 'No data'}</strong>
                        {stu.predictedAttendance !== null && ` • Proj: ${stu.predictedAttendance}%`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <RiskCategoryBadge category={stu.riskCategory} size="xs" />
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </GlassCard>

        {/* Explainability + Scenario Forecasting */}
        <div className="lg:col-span-6 space-y-5">
          {selectedStudent ? (
            <>
              <GlassCard className="p-5 space-y-3 border-violet-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#172033]">
                      {selectedStudent.studentName} ({selectedStudent.erpId})
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Model: {selectedStudent.modelVersion} • Confidence: {selectedStudent.confidence}
                      {selectedStudent.uncertaintyMargin ? ` (±${selectedStudent.uncertaintyMargin}%)` : ''} • Risk Score: {selectedStudent.riskScore}/100
                    </p>
                  </div>
                  <RiskCategoryBadge category={selectedStudent.riskCategory} confidence={selectedStudent.confidence} />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="font-bold text-[#172033]">Contributing Risk Factors (Verified Data):</div>
                  {(selectedStudent.contributingFactors || []).map((f: string, idx: number) => (
                    <div key={idx} className="text-[#64748B]">• {f}</div>
                  ))}
                </div>

                <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100">
                  <div className="font-bold text-emerald-700">Recommended Supportive Actions:</div>
                  {(selectedStudent.recommendedActions || []).map((a: string, idx: number) => (
                    <div key={idx} className="text-emerald-900">• {a}</div>
                  ))}
                </div>
              </GlassCard>

              <ScenarioCalculatorCard
                studentId={selectedStudent.studentId}
                studentName={selectedStudent.studentName}
                subjects={selectedStudent.subjectBreakdown || []}
                compact
              />
            </>
          ) : (
            <GlassCard className="p-6 text-xs text-[#64748B]">Select a student to inspect risk factors &amp; forecasts.</GlassCard>
          )}
        </div>
      </div>

      {/* Saved Batch Prediction History */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <History className="w-4 h-4 text-[#7655E8]" /> Saved Prediction Provenance Snapshots
        </h3>
        {history.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            Click "Run &amp; Snapshot Predictions" above to store timestamped prediction provenance logs.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#64748B] font-semibold border-b border-slate-100">
                <tr>
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Actual %</th>
                  <th className="px-3 py-2">Predicted %</th>
                  <th className="px-3 py-2">Risk Level</th>
                  <th className="px-3 py-2">Model Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h, i) => (
                  <tr key={h._id || i}>
                    <td className="px-3 py-2 text-[#64748B]">{new Date(h.generatedAt).toLocaleString()}</td>
                    <td className="px-3 py-2 font-semibold">
                      {typeof h.studentId === 'object' ? `${h.studentId.name} (${h.studentId.erpId})` : h.studentId}
                    </td>
                    <td className="px-3 py-2">{h.currentAttendance}%</td>
                    <td className="px-3 py-2">{h.predictedAttendance}%</td>
                    <td className="px-3 py-2"><RiskCategoryBadge category={h.riskLevel} size="xs" /></td>
                    <td className="px-3 py-2 font-mono text-[11px]">{h.modelVersion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  )
}

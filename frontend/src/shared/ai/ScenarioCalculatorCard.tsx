import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Calculator, Sparkles, Info, CheckCircle2, AlertTriangle } from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { GlassCard } from '../ui/GlassCard'
import { PrimaryButton } from '../ui/Buttons'
import { aiApi } from '../../services/api'
import { cn } from '../utils/cn'

interface ScenarioCalculatorCardProps {
  studentId: string
  studentName?: string
  subjects?: Array<{ subjectId: string; subjectCode?: string; code?: string; subjectName?: string; name?: string }>
  compact?: boolean
}

export function ScenarioCalculatorCard({
  studentId,
  studentName,
  subjects = [],
  compact = false,
}: ScenarioCalculatorCardProps) {
  const [forecast, setForecast] = useState<any>(null)
  const [simulation, setSimulation] = useState<any>(null)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('')
  const [mode, setMode] = useState<'attend_all' | 'miss_next' | 'miss_n' | 'target_rate'>('attend_all')
  const [missedCount, setMissedCount] = useState<number>(2)
  const [targetPct, setTargetPct] = useState<number>(80)
  const [remainingOverride, setRemainingOverride] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(true)
  const [simulating, setSimulating] = useState<boolean>(false)

  useEffect(() => {
    if (!studentId) return
    let active = true
    async function load() {
      setLoading(true)
      try {
        const res = await aiApi.getForecast(studentId, {
          subjectId: selectedSubjectId || undefined,
          remainingClasses: remainingOverride ? Number(remainingOverride) : undefined,
        })
        if (active && res.success) {
          setForecast(res.data)
        }
      } catch (err: any) {
        if (active) toast.error(err.response?.data?.message || 'Could not load attendance forecast')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [studentId, selectedSubjectId])

  const runSimulation = async () => {
    setSimulating(true)
    try {
      const res = await aiApi.simulateAttendance({
        studentId,
        subjectId: selectedSubjectId || undefined,
        remainingClassesOverride: remainingOverride ? Number(remainingOverride) : undefined,
        mode,
        missedFutureClasses: mode === 'miss_n' ? missedCount : undefined,
        futureAttendancePercentage: mode === 'target_rate' ? targetPct : undefined,
      })
      if (res.success) {
        setSimulation(res.data)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Simulation failed')
    } finally {
      setSimulating(false)
    }
  }

  return (
    <GlassCard className={cn('p-5 space-y-5', compact && 'p-4')}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-violet-100 text-[#7655E8] flex items-center justify-center">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#172033]">
                Attendance Forecast &amp; Scenario Simulator
              </h3>
              <p className="text-xs text-[#64748B]">
                {studentName ? `${studentName} • ` : ''}Mathematical scenario model (Best / Expected / Worst cases — not guaranteed)
              </p>
            </div>
          </div>
        </div>

        {subjects.length > 0 && (
          <select
            value={selectedSubjectId}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value)
              setSimulation(null)
            }}
            className="py-1.5 px-3 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
          >
            <option value="">All Subjects Combined</option>
            {subjects.map((sub) => (
              <option key={sub.subjectId} value={sub.subjectId}>
                {sub.subjectCode || sub.code} – {sub.subjectName || sub.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="h-44 rounded-2xl bg-slate-100/80 animate-pulse" />
      ) : forecast ? (
        <>
          {/* Scenario Outcome KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white/80 border border-slate-200/80">
              <div className="text-[11px] font-semibold text-[#64748B]">Current Actual</div>
              <div className="text-xl font-extrabold text-[#172033] mt-0.5">
                {forecast.currentAttendance !== null ? `${forecast.currentAttendance}%` : 'No data'}
              </div>
              <div className="text-[11px] text-[#64748B]">
                {forecast.attendedClasses}/{forecast.conductedClasses} classes
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
              <div className="text-[11px] font-semibold text-emerald-700">Best-Case (Attend All)</div>
              <div className="text-xl font-extrabold text-emerald-800 mt-0.5">
                {forecast.bestCase !== null ? `${forecast.bestCase}%` : 'N/A'}
              </div>
              <div className="text-[11px] text-emerald-700">+{forecast.remainingClasses} remaining classes</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-200/80">
              <div className="text-[11px] font-semibold text-[#7655E8]">Expected Trajectory</div>
              <div className="text-xl font-extrabold text-[#4F46E5] mt-0.5">
                {forecast.expectedCase !== null ? `${forecast.expectedCase}%` : 'N/A'}
              </div>
              <div className="text-[11px] text-violet-700">Weighted rate projection</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200/80">
              <div className="text-[11px] font-semibold text-rose-700">Worst-Case Floor</div>
              <div className="text-xl font-extrabold text-rose-800 mt-0.5">
                {forecast.worstCase !== null ? `${forecast.worstCase}%` : 'N/A'}
              </div>
              <div className="text-[11px] text-rose-700">
                {forecast.classesRequiredToReachThreshold > 0
                  ? `Need ${forecast.classesRequiredToReachThreshold} consecutive to hit 75%`
                  : `Can miss up to ${forecast.safeSkipsRemaining} classes`}
              </div>
            </div>
          </div>

          {/* Trajectory Area Chart */}
          {forecast.projectionSeries?.length > 1 && (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecast.projectionSeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="step" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <ReferenceLine y={forecast.requiredThreshold} stroke="#E65362" strokeDasharray="4 4" label={{ value: '75%', fill: '#E65362', fontSize: 10 }} />
                  <Area type="monotone" dataKey="bestCase" name="Best Case %" stroke="#10B981" fill="#10B981" fillOpacity={0.14} strokeWidth={2} />
                  <Area type="monotone" dataKey="expectedCase" name="Expected (Sim) %" stroke="#7655E8" fill="#7655E8" fillOpacity={0.15} strokeWidth={2.5} />
                  <Area type="monotone" dataKey="worstCase" name="Worst Case %" stroke="#E65362" fill="#E65362" fillOpacity={0.08} strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Interactive Scenario Controls */}
          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-3">
            <div className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#7655E8]" /> Interactive Scenario Calculator
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Scenario Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as any)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
                >
                  <option value="attend_all">Attend every remaining class</option>
                  <option value="miss_next">Miss the next class</option>
                  <option value="miss_n">Miss specified number of classes</option>
                  <option value="target_rate">Attend specified % of remaining</option>
                </select>
              </div>

              {mode === 'miss_n' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Classes to Miss</label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(50, forecast.remainingClasses || 30)}
                    value={missedCount}
                    onChange={(e) => setMissedCount(Number(e.target.value))}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
                  />
                </div>
              )}

              {mode === 'target_rate' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Future Attendance %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={targetPct}
                    onChange={(e) => setTargetPct(Number(e.target.value))}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Remaining Classes (default {forecast.remainingClasses})
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  placeholder={String(forecast.remainingClasses)}
                  value={remainingOverride}
                  onChange={(e) => setRemainingOverride(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
                />
              </div>

              <div>
                <PrimaryButton size="sm" variant="violet" isLoading={simulating} onClick={runSimulation} className="w-full">
                  Calculate Scenario
                </PrimaryButton>
              </div>
            </div>

            {simulation && (
              <div
                className={cn(
                  'p-3.5 rounded-xl border text-xs space-y-1',
                  simulation.meetsRequirement
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50/80 border-amber-200 text-amber-900'
                )}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="flex items-center gap-1.5">
                    {simulation.meetsRequirement ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    )}
                    {simulation.scenarioLabel}
                  </span>
                  <span className="text-sm font-extrabold">
                    Projected: {simulation.projectedAttendance}% ({simulation.meetsRequirement ? 'Meets 75%' : 'Below 75%'})
                  </span>
                </div>
                <p className="text-[11px] opacity-90">
                  Simulated future classes attended: {simulation.simulatedFutureAttended}/{simulation.remainingClasses}.{' '}
                  {simulation.classesRequiredToReachThreshold > 0
                    ? `To reach ${simulation.requiredThreshold}%, student must attend ${simulation.classesRequiredToReachThreshold} upcoming classes (${simulation.isRecoveryPossible ? 'achievable' : 'exceeds remaining schedule'}).`
                    : `Safe margin: up to ${simulation.safeSkipsAllowed} skips stay ≥ ${simulation.requiredThreshold}%.`}
                </p>
              </div>
            )}
          </div>

          {/* Transparent Assumptions Disclosure */}
          <div className="text-[11px] text-[#64748B] bg-white/60 rounded-xl p-3 border border-slate-200/70 space-y-1">
            <div className="font-bold text-[#172033] flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-blue-600" /> Projection Formula &amp; Stated Assumptions
            </div>
            {(forecast.assumptions || []).map((a: string, i: number) => (
              <div key={i}>• {a}</div>
            ))}
          </div>
        </>
      ) : (
        <div className="text-xs text-[#64748B]">Unable to compute forecast for selected criteria.</div>
      )}
    </GlassCard>
  )
}

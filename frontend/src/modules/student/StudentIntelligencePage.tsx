import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  MessageSquare,
  Info,
  Sparkles,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { ScenarioCalculatorCard } from '../../shared/ai'
import { analyticsApi, aiApi } from '../../services/api'
import { useAuth } from '../auth/AuthContext'

export function StudentIntelligencePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const studentId = user?.id || (user as any)?._id || ''

  const [riskProfile, setRiskProfile] = useState<any>(null)
  const [forecast, setForecast] = useState<any>(null)
  const [trends, setTrends] = useState<any>(null)
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!studentId) return
    async function loadPersonalIntelligence() {
      setLoading(true)
      try {
        const [rRes, fRes, tRes, recRes] = await Promise.all([
          aiApi.getStudentRisk(studentId),
          aiApi.getForecast(studentId),
          analyticsApi.getAttendanceTrends({}),
          aiApi.getRecommendations({}),
        ])
        if (rRes.success) setRiskProfile(rRes.data)
        if (fRes.success) setForecast(fRes.data)
        if (tRes.success) setTrends(tRes.data)
        if (recRes.success) setRecommendations(recRes.data || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Unable to load personal attendance insights')
      } finally {
        setLoading(false)
      }
    }
    loadPersonalIntelligence()
  }, [studentId])

  const subjects = riskProfile?.subjectBreakdown || []

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance Intelligence & Forecast"
        subtitle="Personal attendance health, subject standing, required recovery planner, and interactive semester calculator."
        badge="Private Personal View"
        actions={
          <PrimaryButton
            size="sm"
            variant="violet"
            onClick={() => navigate('/student/copilot')}
            icon={<MessageSquare className="w-3.5 h-3.5" />}
          >
            Ask UniS Intelligence
          </PrimaryButton>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : !riskProfile ? (
        <GlassCard className="p-6 text-xs text-[#64748B]">
          No enrollment or attendance data found for your account yet.
        </GlassCard>
      ) : (
        <>
          {/* Student KPI Summary (Friendly, Non-Punitive Language) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Current Attendance"
              value={riskProfile.currentAttendance !== null ? `${riskProfile.currentAttendance}%` : 'No classes'}
              icon={CheckCircle2}
              color={(riskProfile.currentAttendance ?? 100) >= 75 ? 'emerald' : 'rose'}
              subtitle={`${riskProfile.attendedClasses} of ${riskProfile.conductedClasses} classes attended`}
            />
            <StatCard
              title="Projected Semester End"
              value={forecast?.expectedCase !== null ? `${forecast.expectedCase}%` : 'Pending data'}
              icon={TrendingUp}
              color="violet"
              subtitle={`Simulation across ${forecast?.remainingClasses ?? 0} remaining classes`}
            />
            <StatCard
              title="To Reach 75% Target"
              value={
                forecast?.classesRequiredToReachThreshold > 0
                  ? `${forecast.classesRequiredToReachThreshold} classes`
                  : 'On Track'
              }
              icon={AlertTriangle}
              color={forecast?.classesRequiredToReachThreshold > 0 ? 'amber' : 'emerald'}
              subtitle={
                forecast?.classesRequiredToReachThreshold > 0
                  ? 'Consecutive classes needed'
                  : `Can safely miss up to ${forecast?.safeSkipsRemaining ?? 0} classes`
              }
            />
            <StatCard
              title="Enrolled Subjects"
              value={subjects.length}
              icon={BookOpen}
              color="blue"
              subtitle={`Section ${riskProfile.section}`}
            />
          </div>

          {/* Plain Language Personal Status Summary */}
          <GlassCard className="p-5 space-y-2 border-violet-200/70">
            <div className="flex items-center gap-2 text-sm font-bold text-[#172033]">
              <Info className="w-4 h-4 text-[#7655E8]" /> What Your Attendance Numbers Mean
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              {(riskProfile.currentAttendance ?? 100) >= 75
                ? `You are currently meeting the ${forecast?.requiredThreshold || 75}% attendance requirement (${riskProfile.attendedClasses}/${riskProfile.conductedClasses} classes). Keeping up your regular attendance maintains a comfortable buffer.`
                : `You are currently below the ${forecast?.requiredThreshold || 75}% requirement at ${riskProfile.currentAttendance}%. Attending the next ${forecast?.classesRequiredToReachThreshold || 1} upcoming classes continuously helps bring your average back up.`}
            </p>
            <div className="space-y-1 pt-1 text-xs text-[#172033]">
              {(riskProfile.contributingFactors || []).map((f: string, idx: number) => (
                <div key={idx}>• {f}</div>
              ))}
            </div>
          </GlassCard>

          {/* Personal Charts: Subject-wise Attendance + Personal Date Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <GlassCard className="p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Subject-Wise Attendance Standing</h3>
              {subjects.filter((s: any) => s.conductedClasses > 0).length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjects.filter((s: any) => s.conductedClasses > 0)} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="subjectCode" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="attendancePercentage" name="Attendance %" fill="#10B981" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
                  No subject sessions completed yet.
                </div>
              )}
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">My Attendance Trend Over Time</h3>
              {trends?.dailyTrends?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends.dailyTrends} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="attendanceRate" name="My Turnout %" stroke="#7655E8" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
                  Trend appears once multiple session dates are completed.
                </div>
              )}
            </GlassCard>
          </div>

          {/* Interactive Student Scenario Calculator */}
          <ScenarioCalculatorCard
            studentId={studentId}
            studentName={user?.name}
            subjects={subjects}
          />

          {/* Personal Alerts & Actionable Guidance */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7655E8]" /> Personal Alerts &amp; Suggested Steps
            </h3>
            {recommendations.length === 0 ? (
              <p className="text-xs text-[#64748B]">No alerts right now — keep attending scheduled sessions regularly.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {recommendations.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-2xl bg-white border border-slate-200/80 space-y-1">
                    <div className="font-bold text-[#172033]">{r.title}</div>
                    <p className="text-[#64748B]">{r.description}</p>
                    <div className="text-emerald-700 font-semibold">{r.recommendation}</div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </>
      )}
    </div>
  )
}

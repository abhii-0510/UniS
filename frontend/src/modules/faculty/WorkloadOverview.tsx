import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Clock, BookOpen, Calendar, Layers } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton } from '../../shared/ui/States'
import { facultyApi } from '../../services/api'

export function WorkloadOverview() {
  const [data, setData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const res = await facultyApi.getMyWorkload()
        if (res.success) setData(res.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load workload data')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={5} />

  const subjects = data?.assignedSubjects || []
  const totalLectureHrs = subjects.reduce((s: number, sub: any) => s + (sub.weeklyLectureHours || 0), 0)
  const totalPracticalHrs = subjects.reduce((s: number, sub: any) => s + (sub.practicalHours || 0), 0)

  const chartData = subjects.map((sub: any) => ({
    code: sub.code,
    lecture: sub.weeklyLectureHours || 0,
    practical: sub.practicalHours || 0,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teaching Workload & Credit Load"
        subtitle="Weekly distribution of lecture hours, practical labs, and active timetable commitments."
        badge={`${data?.weeklyScheduledHours ?? 0} hrs Scheduled`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Scheduled Weekly Hours" value={`${data?.weeklyScheduledHours ?? 0} hrs`} icon={Clock} color="violet" />
        <StatCard title="Assigned Lecture Hours" value={`${totalLectureHrs} hrs`} icon={BookOpen} color="emerald" />
        <StatCard title="Practical / Lab Hours" value={`${totalPracticalHrs} hrs`} icon={Layers} color="blue" />
        <StatCard title="Weekly Timetable Slots" value={data?.weeklyClassesCount ?? 0} icon={Calendar} color="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6">
          <GlassCard className="p-5 h-full">
            <h3 className="text-base font-bold text-[#172033] mb-1">Hours Allocation by Subject</h3>
            <p className="text-xs text-[#64748B] mb-4">Weekly lecture vs practical contact hours</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="code" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="lecture" name="Lecture Hrs" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="practical" name="Practical Hrs" fill="#7655E8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>

        <div className="lg:col-span-6">
          <GlassCard className="p-5 h-full">
            <h3 className="text-base font-bold text-[#172033] mb-4">Subject Load Breakdown</h3>
            <div className="space-y-3">
              {subjects.map((sub: any) => (
                <div key={sub._id || sub.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#172033]">
                      <span className="font-mono text-emerald-700 mr-2">{sub.code}</span>
                      {sub.name}
                    </div>
                    <div className="text-[#64748B] mt-0.5">
                      {sub.program?.code} • {sub.credits} Credits
                    </div>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={`${sub.weeklyLectureHours}L + ${sub.practicalHours}P`} variant="faculty" />
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}

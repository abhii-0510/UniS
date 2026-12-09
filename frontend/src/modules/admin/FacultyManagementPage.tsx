import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { GraduationCap, BookOpen, Clock, Mail, Phone, Eye } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { UserAvatar } from '../../shared/ui/UserAvatar'
import { Modal } from '../../shared/ui/Modal'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { facultyApi, departmentsApi } from '../../services/api'

export function FacultyManagementPage() {
  const [faculty, setFaculty] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [deptFilter, setDeptFilter] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [selectedFaculty, setSelectedFaculty] = useState<any | null>(null)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const [facRes, deptRes] = await Promise.all([
          facultyApi.list({ department: deptFilter }),
          departmentsApi.list(),
        ])
        if (facRes.success) setFaculty(facRes.data)
        if (deptRes.success) setDepartments(deptRes.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load faculty directory')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [deptFilter])

  const openDetail = async (member: any) => {
    try {
      const res = await facultyApi.getOne(member._id || member.id)
      if (res.success) setSelectedFaculty(res.data)
    } catch {
      setSelectedFaculty(member)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Directory & Teaching Load"
        subtitle="Inspect faculty profiles, assigned subjects, and weekly lecture hour allocations across departments."
        badge={`${faculty.length} Faculty Members`}
      />

      <GlassCard className="p-4 max-w-md">
        <SelectInput
          label="Filter by Department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          placeholder="All Departments"
          options={departments.map((d) => ({ value: d.name, label: `${d.name} (${d.code})` }))}
        />
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : faculty.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-8 h-8 text-slate-400" />}
          title="No faculty members found"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {faculty.map((f) => (
            <GlassCard key={f._id || f.id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={f.name} role="faculty" size="md" />
                    <div>
                      <h3 className="text-sm font-bold text-[#172033]">{f.name}</h3>
                      <div className="text-xs font-mono font-semibold text-violet-700">{f.erpId}</div>
                    </div>
                  </div>
                  <StatusBadge status={f.status} variant={f.status} />
                </div>

                <div className="text-xs text-[#64748B] mb-3">{f.department}</div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center text-xs mb-3">
                  <div>
                    <div className="font-extrabold text-[#172033]">{f.assignedSubjectsCount ?? 0}</div>
                    <div className="text-[10px] text-[#64748B]">Subjects</div>
                  </div>
                  <div>
                    <div className="font-extrabold text-[#172033]">{f.weeklyClassesCount ?? 0}</div>
                    <div className="text-[10px] text-[#64748B]">Classes/Wk</div>
                  </div>
                  <div>
                    <div className="font-extrabold text-emerald-700">{f.weeklyScheduledHours ?? 0}h</div>
                    <div className="text-[10px] text-[#64748B]">Workload</div>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <Mail className="w-3 h-3 text-slate-400" /> {f.email}
                  </div>
                  {f.phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-slate-400" /> {f.phone}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => openDetail(f)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:text-violet-800"
                >
                  <Eye className="w-3.5 h-3.5" /> Inspect Subjects &amp; Load
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal
        isOpen={!!selectedFaculty}
        onClose={() => setSelectedFaculty(null)}
        title={`Faculty Profile • ${selectedFaculty?.name}`}
        maxWidth="lg"
      >
        {selectedFaculty && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 grid grid-cols-2 gap-2">
              <div><strong>ERP ID:</strong> <span className="font-mono">{selectedFaculty.erpId}</span></div>
              <div><strong>Department:</strong> {selectedFaculty.department}</div>
              <div><strong>Assigned Subjects:</strong> {selectedFaculty.assignedSubjects?.length || 0}</div>
              <div><strong>Scheduled Load:</strong> {selectedFaculty.weeklyScheduledHours ?? 0} hrs/week</div>
            </div>

            <div>
              <h4 className="font-bold text-[#172033] mb-2 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-600" /> Assigned Subjects
              </h4>
              {(selectedFaculty.assignedSubjects || []).length === 0 ? (
                <p className="text-[#64748B]">No subjects assigned.</p>
              ) : (
                <div className="space-y-2">
                  {selectedFaculty.assignedSubjects.map((s: any) => (
                    <div key={s._id || s.id} className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold text-emerald-700 mr-2">{s.code}</span>
                        <span className="font-bold text-[#172033]">{s.name}</span>
                      </div>
                      <span className="text-[#64748B]">{s.credits} Credits</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-[#172033] mb-2 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-violet-600" /> Scheduled Teaching Slots
              </h4>
              {(selectedFaculty.timetable || []).length === 0 ? (
                <p className="text-[#64748B]">No weekly timetable classes scheduled.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedFaculty.timetable.map((t: any) => (
                    <div key={t._id || t.id} className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#172033]">{t.weekday} • {t.startTime}–{t.endTime}</span>
                        <div className="text-[#64748B]">{t.subject?.code} {t.subject?.name} • Section {t.section}</div>
                      </div>
                      <span className="font-mono font-semibold text-blue-700">Room {t.classroom?.roomNumber}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

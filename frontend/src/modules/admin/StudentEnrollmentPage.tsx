import React, { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { GraduationCap, Plus, ArrowLeftRight, History, Trash2, AlertCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SearchInput } from '../../shared/ui/SearchInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { Modal } from '../../shared/ui/Modal'
import { FormInput } from '../../shared/ui/FormInput'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { enrollmentsApi, programsApi, academicYearsApi, semestersApi } from '../../services/api'

export function StudentEnrollmentPage() {
  const [enrollments, setEnrollments] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [programs, setPrograms] = useState<any[]>([])
  const [years, setYears] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [progFilter, setProgFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')

  const [isEnrollOpen, setIsEnrollOpen] = useState(false)
  const [transferTarget, setTransferTarget] = useState<any | null>(null)
  const [historyTarget, setHistoryTarget] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [enrollForm, setEnrollForm] = useState({
    student: '',
    program: '',
    academicYear: '',
    semester: '',
    section: 'CS-3A',
    enrollmentDate: new Date().toISOString().slice(0, 10),
  })

  const [transferForm, setTransferForm] = useState({ newSection: '', reason: '' })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [enrRes, stuRes, progRes, ayRes, semRes] = await Promise.all([
        enrollmentsApi.list({ program: progFilter, semester: semFilter, section: sectionFilter, search }),
        enrollmentsApi.listStudents(),
        programsApi.list(),
        academicYearsApi.list(),
        semestersApi.list(),
      ])
      if (enrRes.success) setEnrollments(enrRes.data)
      if (stuRes.success) setStudents(stuRes.data)
      if (progRes.success) setPrograms(progRes.data)
      if (ayRes.success) setYears(ayRes.data)
      if (semRes.success) setSemesters(semRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load enrollments')
    } finally {
      setIsLoading(false)
    }
  }, [progFilter, semFilter, sectionFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openEnrollModal = () => {
    setFormError(null)
    const activeAy = years.find((y) => y.isActive) || years[0]
    const defaultProg = programs[0]
    const matchingSem = semesters.find(
      (s) => (s.program?._id || s.program) === (defaultProg?._id || defaultProg?.id)
    ) || semesters[0]

    setEnrollForm({
      student: students[0]?._id || students[0]?.id || '',
      program: defaultProg?._id || defaultProg?.id || '',
      academicYear: activeAy?._id || activeAy?.id || '',
      semester: matchingSem?._id || matchingSem?.id || '',
      section: 'CS-3A',
      enrollmentDate: new Date().toISOString().slice(0, 10),
    })
    setIsEnrollOpen(true)
  }

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormError(null)
    try {
      await enrollmentsApi.create(enrollForm)
      toast.success('Student enrolled cleanly (existing auth account preserved)')
      setIsEnrollOpen(false)
      loadData()
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Enrollment failed'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transferTarget) return
    setIsSubmitting(true)
    setFormError(null)
    try {
      await enrollmentsApi.transferSection(transferTarget._id || transferTarget.id, transferForm)
      toast.success(`Transferred to section ${transferForm.newSection.toUpperCase()}`)
      setTransferTarget(null)
      loadData()
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Transfer validation failed'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await enrollmentsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Enrollment removed')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete')
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredModalSemesters = semesters.filter(
    (s) =>
      (!enrollForm.program || (s.program?._id || s.program) === enrollForm.program) &&
      (!enrollForm.academicYear || (s.academicYear?._id || s.academicYear) === enrollForm.academicYear)
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Academic Enrollment"
        subtitle="Enroll students into degree programs, academic years, semesters & sections without duplicating login accounts."
        badge={`${enrollments.length} Enrollments`}
        actions={
          <PrimaryButton size="sm" onClick={openEnrollModal} icon={<Plus className="w-4 h-4" />}>
            Enroll Student
          </PrimaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SearchInput
            placeholder="Search student, ERP ID, section..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
          <SelectInput
            value={progFilter}
            onChange={(e) => setProgFilter(e.target.value)}
            placeholder="All Programs"
            options={programs.map((p) => ({ value: p._id || p.id, label: `${p.code} • ${p.name}` }))}
          />
          <SelectInput
            value={semFilter}
            onChange={(e) => setSemFilter(e.target.value)}
            placeholder="All Semesters"
            options={semesters.map((s) => ({ value: s._id || s.id, label: s.name }))}
          />
          <FormInput
            placeholder="Filter Section (e.g. CS-3A)"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-8 h-8 text-slate-400" />}
          title="No enrollment records found"
          action={{ label: 'Enroll Student', onClick: openEnrollModal, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-[#172033]">
              <thead className="bg-slate-50/90 text-xs font-semibold text-[#64748B] uppercase border-b border-slate-200/70">
                <tr>
                  <th className="px-5 py-3.5">Student &amp; ERP ID</th>
                  <th className="px-5 py-3.5">Program</th>
                  <th className="px-5 py-3.5">Academic Year / Sem</th>
                  <th className="px-5 py-3.5">Section</th>
                  <th className="px-5 py-3.5">Enrolled</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrollments.map((enr) => {
                  const id = enr._id || enr.id
                  return (
                    <tr key={id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-[#172033]">{enr.student?.name}</div>
                        <div className="font-mono text-[11px] font-semibold text-emerald-700">{enr.student?.erpId}</div>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <div className="font-semibold text-[#172033]">{enr.program?.name}</div>
                        <div className="text-[#64748B]">{enr.program?.department?.name}</div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B]">
                        {enr.academicYear?.name} • Sem {enr.semester?.semesterNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-mono font-bold">
                          {enr.section}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B]">
                        {new Date(enr.enrollmentDate).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={enr.status} variant={enr.status === 'active' ? 'active' : 'inactive'} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              setFormError(null)
                              setTransferTarget(enr)
                              setTransferForm({ newSection: '', reason: '' })
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50"
                            title="Transfer Section"
                          >
                            <ArrowLeftRight className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setHistoryTarget(enr)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50"
                            title="Academic & Transfer History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(enr)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                            title="Remove Enrollment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Enroll Modal */}
      <Modal
        isOpen={isEnrollOpen}
        onClose={() => setIsEnrollOpen(false)}
        title="Enroll Student in Academic Program"
        description="Links existing verified student credentials to an academic session without modifying auth passwords."
        maxWidth="lg"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleEnroll} className="space-y-4">
          <SelectInput
            label="Existing Student Account"
            value={enrollForm.student}
            onChange={(e) => setEnrollForm((p) => ({ ...p, student: e.target.value }))}
            options={students.map((s) => ({ value: s._id || s.id, label: `${s.name} (${s.erpId})` }))}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectInput
              label="Academic Year"
              value={enrollForm.academicYear}
              onChange={(e) => setEnrollForm((p) => ({ ...p, academicYear: e.target.value }))}
              options={years.map((y) => ({ value: y._id || y.id, label: y.name }))}
              required
            />
            <SelectInput
              label="Program"
              value={enrollForm.program}
              onChange={(e) => setEnrollForm((p) => ({ ...p, program: e.target.value }))}
              options={programs.map((p) => ({ value: p._id || p.id, label: `${p.code} • ${p.name}` }))}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Semester"
              value={enrollForm.semester}
              onChange={(e) => setEnrollForm((p) => ({ ...p, semester: e.target.value }))}
              options={filteredModalSemesters.map((s) => ({ value: s._id || s.id, label: s.name }))}
              required
            />
            <FormInput
              label="Section"
              value={enrollForm.section}
              onChange={(e) => setEnrollForm((p) => ({ ...p, section: e.target.value.toUpperCase() }))}
              placeholder="e.g. CS-3A"
              required
            />
            <FormInput
              label="Enrollment Date"
              type="date"
              value={enrollForm.enrollmentDate}
              onChange={(e) => setEnrollForm((p) => ({ ...p, enrollmentDate: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsEnrollOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              Confirm Enrollment
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Transfer Section Modal */}
      <Modal
        isOpen={!!transferTarget}
        onClose={() => setTransferTarget(null)}
        title={`Section Transfer • ${transferTarget?.student?.name}`}
        maxWidth="sm"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleTransfer} className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
            Current Section: <strong className="font-mono text-emerald-700">{transferTarget?.section}</strong>
          </div>
          <FormInput
            label="Target Section"
            value={transferForm.newSection}
            onChange={(e) => setTransferForm((p) => ({ ...p, newSection: e.target.value.toUpperCase() }))}
            placeholder="e.g. CS-3B"
            required
          />
          <FormInput
            label="Reason for Transfer"
            value={transferForm.reason}
            onChange={(e) => setTransferForm((p) => ({ ...p, reason: e.target.value }))}
            placeholder="e.g. Timetable balancing or specialization batch change"
          />
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" size="sm" onClick={() => setTransferTarget(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              Transfer Section
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Transfer History Modal */}
      <Modal
        isOpen={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        title={`Academic History • ${historyTarget?.student?.name}`}
        maxWidth="md"
      >
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <div><strong>ERP ID:</strong> <span className="font-mono">{historyTarget?.student?.erpId}</span></div>
            <div><strong>Program:</strong> {historyTarget?.program?.name}</div>
            <div><strong>Current Section:</strong> {historyTarget?.section}</div>
          </div>
          <h4 className="font-bold text-[#172033]">Section Transfer Log</h4>
          {(historyTarget?.transferHistory || []).length === 0 ? (
            <p className="text-[#64748B]">No section transfers recorded yet.</p>
          ) : (
            historyTarget.transferHistory.map((item: any, idx: number) => (
              <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-[#172033]">
                    {item.fromSection} &rarr; {item.toSection}
                  </div>
                  <div className="text-[#64748B]">{item.reason || 'Administrative transfer'}</div>
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(item.transferredAt).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Remove Enrollment"
        message={`Remove academic enrollment for ${deleteTarget?.student?.name}? Their login account will remain intact.`}
        confirmText="Remove"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

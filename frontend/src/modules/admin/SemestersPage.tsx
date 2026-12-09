import React, { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Calendar, Plus, Edit2, Trash2, AlertCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { Modal } from '../../shared/ui/Modal'
import { FormInput } from '../../shared/ui/FormInput'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { semestersApi, academicYearsApi, programsApi } from '../../services/api'

export function SemestersPage() {
  const [semesters, setSemesters] = useState<any[]>([])
  const [years, setYears] = useState<any[]>([])
  const [programs, setPrograms] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [ayFilter, setAyFilter] = useState('')
  const [progFilter, setProgFilter] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    semesterNumber: '1',
    academicYear: '',
    program: '',
    startDate: '',
    endDate: '',
    status: 'upcoming',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [semRes, ayRes, progRes] = await Promise.all([
        semestersApi.list({ academicYear: ayFilter, program: progFilter }),
        academicYearsApi.list(),
        programsApi.list(),
      ])
      if (semRes.success) setSemesters(semRes.data)
      if (ayRes.success) setYears(ayRes.data)
      if (progRes.success) setPrograms(progRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load semesters')
    } finally {
      setIsLoading(false)
    }
  }, [ayFilter, progFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setFormError(null)
    const activeAy = years.find((y) => y.isActive) || years[0]
    setFormData({
      name: '',
      semesterNumber: '5',
      academicYear: activeAy?._id || activeAy?.id || '',
      program: programs[0]?._id || programs[0]?.id || '',
      startDate: '2026-08-01',
      endDate: '2026-12-20',
      status: 'upcoming',
    })
    setIsModalOpen(true)
  }

  const openEdit = (sem: any) => {
    setEditing(sem)
    setFormError(null)
    setFormData({
      name: sem.name,
      semesterNumber: String(sem.semesterNumber),
      academicYear: sem.academicYear?._id || sem.academicYear?.id || sem.academicYear || '',
      program: sem.program?._id || sem.program?.id || sem.program || '',
      startDate: new Date(sem.startDate).toISOString().slice(0, 10),
      endDate: new Date(sem.endDate).toISOString().slice(0, 10),
      status: sem.status || 'upcoming',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormError(null)
    try {
      const payload = { ...formData, semesterNumber: Number(formData.semesterNumber) }
      if (editing) {
        await semestersApi.update(editing._id || editing.id, payload)
        toast.success('Semester updated')
      } else {
        await semestersApi.create(payload)
        toast.success('Semester created')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Validation failed'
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
      await semestersApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Semester deleted')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete semester')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Semesters & Academic Calendar"
        subtitle="Manage odd/even academic terms with automatic same-program overlap protection."
        badge={`${semesters.length} Semesters`}
        actions={
          <PrimaryButton size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Create Semester
          </PrimaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SelectInput
            value={ayFilter}
            onChange={(e) => setAyFilter(e.target.value)}
            placeholder="All Academic Years"
            options={years.map((y) => ({ value: y._id || y.id, label: `${y.name}${y.isActive ? ' (Active)' : ''}` }))}
          />
          <SelectInput
            value={progFilter}
            onChange={(e) => setProgFilter(e.target.value)}
            placeholder="All Programs"
            options={programs.map((p) => ({ value: p._id || p.id, label: `${p.name} (${p.code})` }))}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : semesters.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-8 h-8 text-slate-400" />}
          title="No semesters found"
          action={{ label: 'Create Semester', onClick: openCreate, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-[#172033]">
              <thead className="bg-slate-50/90 text-xs font-semibold text-[#64748B] uppercase border-b border-slate-200/70">
                <tr>
                  <th className="px-5 py-3.5">Semester</th>
                  <th className="px-5 py-3.5">Sem #</th>
                  <th className="px-5 py-3.5">Program</th>
                  <th className="px-5 py-3.5">Academic Year</th>
                  <th className="px-5 py-3.5">Period Dates</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {semesters.map((sem) => {
                  const id = sem._id || sem.id
                  return (
                    <tr key={id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-bold text-[#172033]">{sem.name}</td>
                      <td className="px-5 py-3.5 font-mono font-bold text-emerald-700">
                        Sem {sem.semesterNumber}
                      </td>
                      <td className="px-5 py-3.5 text-[#64748B]">
                        {sem.program?.code || ''} • {sem.program?.name}
                      </td>
                      <td className="px-5 py-3.5 font-semibold">{sem.academicYear?.name}</td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B]">
                        {new Date(sem.startDate).toLocaleDateString()} – {new Date(sem.endDate).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          status={sem.status}
                          variant={sem.status === 'active' ? 'live' : sem.status === 'completed' ? 'inactive' : 'student'}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(sem)} className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeleteTarget(sem)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50">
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

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create Academic Semester'}
        maxWidth="lg"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FormInput
                label="Semester Name"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Odd Semester 2026 (Sem 5)"
                required
              />
            </div>
            <FormInput
              label="Semester #"
              type="number"
              min="1"
              max="12"
              value={formData.semesterNumber}
              onChange={(e) => setFormData((p) => ({ ...p, semesterNumber: e.target.value }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectInput
              label="Academic Year"
              value={formData.academicYear}
              onChange={(e) => setFormData((p) => ({ ...p, academicYear: e.target.value }))}
              options={years.map((y) => ({ value: y._id || y.id, label: y.name }))}
              required
            />
            <SelectInput
              label="Program"
              value={formData.program}
              onChange={(e) => setFormData((p) => ({ ...p, program: e.target.value }))}
              options={programs.map((p) => ({ value: p._id || p.id, label: `${p.name} (${p.code})` }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormInput
              label="Start Date"
              type="date"
              value={formData.startDate}
              onChange={(e) => setFormData((p) => ({ ...p, startDate: e.target.value }))}
              required
            />
            <FormInput
              label="End Date"
              type="date"
              value={formData.endDate}
              onChange={(e) => setFormData((p) => ({ ...p, endDate: e.target.value }))}
              required
            />
            <SelectInput
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Semester'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Semester"
        message={`Delete "${deleteTarget?.name}"? Blocked if subjects, enrollments, or classes reference it.`}
        confirmText="Delete"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

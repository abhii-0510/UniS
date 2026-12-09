import React, { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Calendar, Plus, CheckCircle2, Edit2, Trash2, Zap } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { Modal } from '../../shared/ui/Modal'
import { FormInput } from '../../shared/ui/FormInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { academicYearsApi } from '../../services/api'

export function AcademicYearsPage() {
  const [years, setYears] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    startDate: '',
    endDate: '',
    status: 'upcoming',
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const res = await academicYearsApi.list()
      if (res.success) setYears(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load academic years')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditing(null)
    setFormData({ name: '2027-28', startDate: '2027-07-01', endDate: '2028-06-30', status: 'upcoming' })
    setIsModalOpen(true)
  }

  const openEdit = (y: any) => {
    setEditing(y)
    setFormData({
      name: y.name,
      startDate: new Date(y.startDate).toISOString().slice(0, 10),
      endDate: new Date(y.endDate).toISOString().slice(0, 10),
      status: y.status || 'upcoming',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      if (editing) {
        await academicYearsApi.update(editing._id || editing.id, formData)
        toast.success('Academic year updated')
      } else {
        await academicYearsApi.create(formData)
        toast.success('Academic year created')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Operation failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleActivate = async (y: any) => {
    try {
      await academicYearsApi.activate(y._id || y.id)
      toast.success(`Academic year ${y.name} is now ACTIVE`)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Activation failed')
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await academicYearsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Academic year deleted')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete academic year')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Years"
        subtitle="Manage multi-year academic cycles and designate the active university session."
        badge={`${years.length} Sessions`}
        actions={
          <PrimaryButton size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Create Academic Year
          </PrimaryButton>
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : years.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-8 h-8 text-slate-400" />}
          title="No academic years configured"
          action={{ label: 'Create Academic Year', onClick: openCreate, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {years.map((y) => {
            const id = y._id || y.id
            const isActive = y.isActive || y.status === 'active'
            return (
              <GlassCard
                key={id}
                className={`p-5 flex flex-col justify-between ${isActive ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/40 via-white to-white' : ''}`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Calendar className={`w-5 h-5 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <h3 className="text-lg font-extrabold text-[#172033]">{y.name}</h3>
                    </div>
                    <StatusBadge
                      status={isActive ? 'Active Session' : y.status}
                      variant={isActive ? 'live' : y.status === 'completed' ? 'inactive' : 'student'}
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5 mb-4">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Start Date:</span>
                      <span className="font-semibold text-[#172033]">
                        {new Date(y.startDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">End Date:</span>
                      <span className="font-semibold text-[#172033]">
                        {new Date(y.endDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" /> Current Active Year
                    </span>
                  ) : (
                    <button
                      onClick={() => handleActivate(y)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition-colors"
                    >
                      <Zap className="w-3.5 h-3.5" /> Set Active
                    </button>
                  )}

                  <div className="flex items-center gap-1">
                    <button onClick={() => openEdit(y)} className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => setDeleteTarget(y)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Academic Year ${editing.name}` : 'Create Academic Year'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormInput
            label="Session Name"
            value={formData.name}
            onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. 2027-28"
            required
          />
          <div className="grid grid-cols-2 gap-3">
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
          </div>
          <SelectInput
            label="Initial Status"
            value={formData.status}
            onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
            options={[
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'active', label: 'Active (Deactivates current active)' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Year'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Academic Year"
        message={`Delete academic year "${deleteTarget?.name}"? Deletion is blocked if semesters or enrollments exist.`}
        confirmText="Delete"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { GraduationCap, Plus, Edit2, Trash2, Eye, BookOpen, Users } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SearchInput } from '../../shared/ui/SearchInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { Modal } from '../../shared/ui/Modal'
import { FormInput } from '../../shared/ui/FormInput'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { EmptyState, LoadingSkeleton } from '../../shared/ui/States'
import { programsApi, departmentsApi } from '../../services/api'

export function ProgramsPage() {
  const navigate = useNavigate()
  const [programs, setPrograms] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingProg, setEditingProg] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    degreeType: 'B.Tech',
    department: '',
    duration: '4',
    totalSemesters: '8',
    description: '',
    status: 'active',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [progRes, deptRes] = await Promise.all([
        programsApi.list({ department: deptFilter, search }),
        departmentsApi.list(),
      ])
      if (progRes.success) setPrograms(progRes.data)
      if (deptRes.success) setDepartments(deptRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load programs')
    } finally {
      setIsLoading(false)
    }
  }, [deptFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreate = () => {
    setEditingProg(null)
    setFormData({
      name: '',
      code: '',
      degreeType: 'B.Tech',
      department: departments[0]?._id || departments[0]?.id || '',
      duration: '4',
      totalSemesters: '8',
      description: '',
      status: 'active',
    })
    setIsModalOpen(true)
  }

  const openEdit = (prog: any) => {
    setEditingProg(prog)
    setFormData({
      name: prog.name || '',
      code: prog.code || '',
      degreeType: prog.degreeType || 'B.Tech',
      department: prog.department?._id || prog.department?.id || prog.department || '',
      duration: String(prog.duration ?? 4),
      totalSemesters: String(prog.totalSemesters ?? 8),
      description: prog.description || '',
      status: prog.status || 'active',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const payload = {
        ...formData,
        duration: Number(formData.duration),
        totalSemesters: Number(formData.totalSemesters),
      }
      if (editingProg) {
        await programsApi.update(editingProg._id || editingProg.id, payload)
        toast.success('Program updated successfully')
      } else {
        await programsApi.create(payload)
        toast.success('Program created successfully')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Operation failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await programsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Program deleted')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete program')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Course & Program Catalog"
        subtitle="Manage undergraduate and postgraduate degree structures across university departments."
        badge={`${programs.length} Programs`}
        actions={
          <PrimaryButton size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Add Program
          </PrimaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <SearchInput
              placeholder="Search program name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
          <SelectInput
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            placeholder="All Departments"
            options={departments.map((d) => ({ value: d._id || d.id, label: `${d.name} (${d.code})` }))}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : programs.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-8 h-8 text-slate-400" />}
          title="No academic programs found"
          description="Add degree programs such as B.Tech CSE, B.Tech Biotech, BBA, or MBA."
          action={{ label: 'Add Program', onClick: openCreate, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {programs.map((prog) => {
            const id = prog._id || prog.id
            return (
              <GlassCard key={id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                      {prog.code}
                    </span>
                    <StatusBadge status={prog.status} variant={prog.status} />
                  </div>

                  <h3 className="text-base font-bold text-[#172033] mb-1">{prog.name}</h3>
                  <p className="text-xs text-[#64748B] mb-3">
                    {prog.department?.name || 'Department'} • {prog.degreeType}
                  </p>

                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center text-xs mb-3">
                    <div>
                      <div className="font-extrabold text-[#172033]">{prog.duration} Yrs</div>
                      <div className="text-[10px] text-[#64748B]">Duration</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-[#172033] flex items-center justify-center gap-1">
                        <BookOpen className="w-3 h-3 text-emerald-600" /> {prog.subjectsCount ?? 0}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Subjects</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-[#172033] flex items-center justify-center gap-1">
                        <Users className="w-3 h-3 text-blue-600" /> {prog.enrolledStudentsCount ?? 0}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Enrolled</div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => navigate(`/admin/programs/${id}`)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    <Eye className="w-3.5 h-3.5" /> Structure &amp; Details
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(prog)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(prog)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                    >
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
        title={editingProg ? `Edit ${editingProg.name}` : 'Create Academic Program'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FormInput
                label="Program Name"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. B.Tech Computer Science and Engineering"
                required
              />
            </div>
            <FormInput
              label="Code"
              value={formData.code}
              onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. BTECH-CSE"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectInput
              label="Degree Type"
              value={formData.degreeType}
              onChange={(e) => setFormData((p) => ({ ...p, degreeType: e.target.value }))}
              options={['B.Tech', 'B.Sc', 'BBA', 'BCA', 'MBA', 'M.Tech', 'M.Sc', 'Ph.D', 'Other'].map((d) => ({ value: d, label: d }))}
            />
            <SelectInput
              label="Department"
              value={formData.department}
              onChange={(e) => setFormData((p) => ({ ...p, department: e.target.value }))}
              options={departments.map((d) => ({ value: d._id || d.id, label: d.name }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormInput
              label="Duration (Years)"
              type="number"
              min="1"
              max="6"
              value={formData.duration}
              onChange={(e) => setFormData((p) => ({ ...p, duration: e.target.value }))}
            />
            <FormInput
              label="Total Semesters"
              type="number"
              min="1"
              max="12"
              value={formData.totalSemesters}
              onChange={(e) => setFormData((p) => ({ ...p, totalSemesters: e.target.value }))}
            />
            <SelectInput
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          </div>

          <FormInput
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
            placeholder="Program objectives and specialization overview"
          />

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editingProg ? 'Update Program' : 'Create Program'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Program"
        message={`Delete "${deleteTarget?.name}" (${deleteTarget?.code})?`}
        confirmText="Delete"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

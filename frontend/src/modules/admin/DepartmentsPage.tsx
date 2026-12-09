import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Building2, Plus, Edit2, Trash2, Eye, Power, Mail, Phone, Users, BookOpen, GraduationCap } from 'lucide-react'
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
import { departmentsApi, facultyApi } from '../../services/api'

export function DepartmentsPage() {
  const navigate = useNavigate()
  const [departments, setDepartments] = useState<any[]>([])
  const [facultyList, setFacultyList] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingDept, setEditingDept] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    headOfDept: '',
    contactEmail: '',
    contactPhone: '',
    status: 'active',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [deptRes, facRes] = await Promise.all([
        departmentsApi.list({ search, status: statusFilter }),
        facultyApi.list(),
      ])
      if (deptRes.success) setDepartments(deptRes.data)
      if (facRes.success) setFacultyList(facRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load departments')
    } finally {
      setIsLoading(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreateModal = () => {
    setEditingDept(null)
    setFormData({ name: '', code: '', description: '', headOfDept: '', contactEmail: '', contactPhone: '', status: 'active' })
    setIsModalOpen(true)
  }

  const openEditModal = (dept: any) => {
    setEditingDept(dept)
    setFormData({
      name: dept.name || '',
      code: dept.code || '',
      description: dept.description || '',
      headOfDept: dept.headOfDept?._id || dept.headOfDept?.id || dept.headOfDept || '',
      contactEmail: dept.contactEmail || '',
      contactPhone: dept.contactPhone || '',
      status: dept.status || 'active',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const payload = { ...formData, headOfDept: formData.headOfDept || null }
      if (editingDept) {
        await departmentsApi.update(editingDept._id || editingDept.id, payload)
        toast.success('Department updated successfully')
      } else {
        await departmentsApi.create(payload)
        toast.success('Department created successfully')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Operation failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleToggleStatus = async (dept: any) => {
    try {
      await departmentsApi.toggleStatus(dept._id || dept.id)
      toast.success('Department status updated')
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to toggle status')
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await departmentsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success(`Department "${deleteTarget.name}" deleted`)
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete department')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments Management"
        subtitle="Configure university schools, assign Heads of Department, and inspect academic units."
        badge={`${departments.length} Departments`}
        actions={
          <PrimaryButton size="sm" onClick={openCreateModal} icon={<Plus className="w-4 h-4" />}>
            Create Department
          </PrimaryButton>
        }
      />

      {/* Search & Filter */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <SearchInput
              placeholder="Search department name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'active', label: 'Active Only' },
              { value: 'inactive', label: 'Inactive Only' },
            ]}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : departments.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-8 h-8 text-slate-400" />}
          title="No departments found"
          description="Create your first academic department to begin adding degree programs and subjects."
          action={{ label: 'Create Department', onClick: openCreateModal, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {departments.map((dept) => {
            const id = dept._id || dept.id
            return (
              <GlassCard key={id} className="p-5 flex flex-col justify-between hover:border-emerald-200/80 transition-all">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/60 flex items-center justify-center font-extrabold text-sm font-mono">
                        {dept.code}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#172033]">{dept.name}</h3>
                        <p className="text-xs text-[#64748B]">
                          HOD: <span className="font-semibold text-[#172033]">{dept.headOfDept?.name || 'Unassigned'}</span>
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={dept.status} variant={dept.status} />
                  </div>

                  {dept.description && (
                    <p className="text-xs text-[#64748B] mb-4 line-clamp-2">{dept.description}</p>
                  )}

                  <div className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50/80 border border-slate-100 text-center text-xs mb-3">
                    <div>
                      <div className="font-extrabold text-[#172033] flex items-center justify-center gap-1">
                        <GraduationCap className="w-3.5 h-3.5 text-blue-600" /> {dept.programsCount ?? 0}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Programs</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-[#172033] flex items-center justify-center gap-1">
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600" /> {dept.subjectsCount ?? 0}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Subjects</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-[#172033] flex items-center justify-center gap-1">
                        <Users className="w-3.5 h-3.5 text-violet-600" /> {dept.facultyCount ?? 0}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Faculty</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-[#172033]">{dept.studentCount ?? 0}</div>
                      <div className="text-[10px] text-[#64748B]">Students</div>
                    </div>
                  </div>

                  {(dept.contactEmail || dept.contactPhone) && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                      {dept.contactEmail && (
                        <span className="flex items-center gap-1">
                          <Mail className="w-3 h-3 text-slate-400" /> {dept.contactEmail}
                        </span>
                      )}
                      {dept.contactPhone && (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" /> {dept.contactPhone}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => navigate(`/admin/departments/${id}`)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Details
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(dept)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                      title="Edit department"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(dept)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                      title="Toggle status"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(dept)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                      title="Delete department"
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingDept ? `Edit ${editingDept.name}` : 'Create Department'}
        description="Configure department identity, leadership, and institutional contact details."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FormInput
                label="Department Name"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Computer Science & Engineering"
                required
              />
            </div>
            <FormInput
              label="Code"
              value={formData.code}
              onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. CSE"
              required
            />
          </div>

          <FormInput
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
            placeholder="Brief school and discipline description"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectInput
              label="Head of Department"
              value={formData.headOfDept}
              onChange={(e) => setFormData((p) => ({ ...p, headOfDept: e.target.value }))}
              placeholder="Select Faculty (Optional)"
              options={facultyList.map((f) => ({ value: f._id || f.id, label: `${f.name} (${f.erpId})` }))}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormInput
              label="Contact Email"
              type="email"
              value={formData.contactEmail}
              onChange={(e) => setFormData((p) => ({ ...p, contactEmail: e.target.value }))}
              placeholder="hod.department@university.edu"
            />
            <FormInput
              label="Contact Phone"
              value={formData.contactPhone}
              onChange={(e) => setFormData((p) => ({ ...p, contactPhone: e.target.value }))}
              placeholder="+91 135 269 4001"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editingDept ? 'Save Changes' : 'Create Department'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Department"
        message={`Attempt to delete "${deleteTarget?.name}" (${deleteTarget?.code})? Deletion will be blocked if active programs, subjects, or accounts still depend on it.`}
        confirmText="Delete Department"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

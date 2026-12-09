import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Plus, Edit2, Trash2, Eye, UserPlus } from 'lucide-react'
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
import { subjectsApi, departmentsApi, programsApi, semestersApi, facultyApi } from '../../services/api'

const SUBJECT_TYPES = ['Theory', 'Practical', 'Laboratory', 'Elective', 'Project']

export function SubjectsPage() {
  const navigate = useNavigate()
  const [subjects, setSubjects] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [programs, setPrograms] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [facultyList, setFacultyList] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [progFilter, setProgFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<any | null>(null)
  const [assignTarget, setAssignTarget] = useState<any | null>(null)
  const [selectedFacultyId, setSelectedFacultyId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    department: '',
    program: '',
    semester: '',
    credits: '4',
    subjectType: 'Theory',
    weeklyLectureHours: '3',
    practicalHours: '0',
    assignedFaculty: '',
    status: 'active',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [subRes, deptRes, progRes, semRes, facRes] = await Promise.all([
        subjectsApi.list({ department: deptFilter, program: progFilter, semester: semFilter, search }),
        departmentsApi.list(),
        programsApi.list(),
        semestersApi.list(),
        facultyApi.list(),
      ])
      if (subRes.success) setSubjects(subRes.data)
      if (deptRes.success) setDepartments(deptRes.data)
      if (progRes.success) setPrograms(progRes.data)
      if (semRes.success) setSemesters(semRes.data)
      if (facRes.success) setFacultyList(facRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load subjects')
    } finally {
      setIsLoading(false)
    }
  }, [deptFilter, progFilter, semFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setFormData({
      name: '',
      code: '',
      department: departments[0]?._id || '',
      program: programs[0]?._id || '',
      semester: semesters[0]?._id || '',
      credits: '4',
      subjectType: 'Theory',
      weeklyLectureHours: '3',
      practicalHours: '0',
      assignedFaculty: '',
      status: 'active',
    })
    setIsModalOpen(true)
  }

  const openEdit = (sub: any) => {
    setEditing(sub)
    setFormData({
      name: sub.name,
      code: sub.code,
      department: sub.department?._id || sub.department || '',
      program: sub.program?._id || sub.program || '',
      semester: sub.semester?._id || sub.semester || '',
      credits: String(sub.credits ?? 3),
      subjectType: sub.subjectType || 'Theory',
      weeklyLectureHours: String(sub.weeklyLectureHours ?? 3),
      practicalHours: String(sub.practicalHours ?? 0),
      assignedFaculty: sub.assignedFaculty?._id || sub.assignedFaculty || '',
      status: sub.status || 'active',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const payload = {
        ...formData,
        credits: Number(formData.credits),
        weeklyLectureHours: Number(formData.weeklyLectureHours),
        practicalHours: Number(formData.practicalHours),
        assignedFaculty: formData.assignedFaculty || null,
      }
      if (editing) {
        await subjectsApi.update(editing._id || editing.id, payload)
        toast.success('Subject updated')
      } else {
        await subjectsApi.create(payload)
        toast.success('Subject created')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Operation failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleAssignFaculty = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignTarget) return
    setIsSubmitting(true)
    try {
      await subjectsApi.assignFaculty(assignTarget._id || assignTarget.id, selectedFacultyId || null)
      toast.success('Faculty assigned to subject')
      setAssignTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Assignment failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await subjectsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Subject deleted')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete subject')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects & Curriculum Catalog"
        subtitle="Define theory, lab, elective & project courses and allocate teaching faculty."
        badge={`${subjects.length} Subjects`}
        actions={
          <PrimaryButton size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Create Subject
          </PrimaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SearchInput
            placeholder="Search subject name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
          <SelectInput
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            placeholder="All Departments"
            options={departments.map((d) => ({ value: d._id || d.id, label: d.name }))}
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
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-8 h-8 text-slate-400" />}
          title="No subjects match current filters"
          action={{ label: 'Create Subject', onClick: openCreate, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-[#172033]">
              <thead className="bg-slate-50/90 text-xs font-semibold text-[#64748B] uppercase border-b border-slate-200/70">
                <tr>
                  <th className="px-5 py-3.5">Code</th>
                  <th className="px-5 py-3.5">Subject Name</th>
                  <th className="px-5 py-3.5">Program / Sem</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Credits / Hrs</th>
                  <th className="px-5 py-3.5">Assigned Faculty</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((sub) => {
                  const id = sub._id || sub.id
                  return (
                    <tr key={id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-mono font-bold text-emerald-700">{sub.code}</td>
                      <td className="px-5 py-3.5 font-bold text-[#172033]">{sub.name}</td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B]">
                        {sub.program?.code} • Sem {sub.semester?.semesterNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          status={sub.subjectType}
                          variant={sub.subjectType === 'Laboratory' || sub.subjectType === 'Practical' ? 'faculty' : 'active'}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold">
                        {sub.credits} Cr • {sub.weeklyLectureHours}L/{sub.practicalHours}P
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {sub.assignedFaculty?.name ? (
                          <span className="font-semibold text-[#172033]">{sub.assignedFaculty.name}</span>
                        ) : (
                          <span className="text-amber-600 font-semibold">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => navigate(`/admin/subjects/${id}`)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setAssignTarget(sub)
                              setSelectedFacultyId(sub.assignedFaculty?._id || sub.assignedFaculty || '')
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50"
                            title="Assign Faculty"
                          >
                            <UserPlus className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEdit(sub)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                            title="Edit Subject"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(sub)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                            title="Delete Subject"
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit ${editing.code}` : 'Create Subject'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FormInput
                label="Subject Name"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Computer Networks"
                required
              />
            </div>
            <FormInput
              label="Code"
              value={formData.code}
              onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. CS-304"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Department"
              value={formData.department}
              onChange={(e) => setFormData((p) => ({ ...p, department: e.target.value }))}
              options={departments.map((d) => ({ value: d._id || d.id, label: d.name }))}
              required
            />
            <SelectInput
              label="Program"
              value={formData.program}
              onChange={(e) => setFormData((p) => ({ ...p, program: e.target.value }))}
              options={programs.map((p) => ({ value: p._id || p.id, label: p.code }))}
              required
            />
            <SelectInput
              label="Semester"
              value={formData.semester}
              onChange={(e) => setFormData((p) => ({ ...p, semester: e.target.value }))}
              options={semesters.map((s) => ({ value: s._id || s.id, label: s.name }))}
              required
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <SelectInput
              label="Subject Type"
              value={formData.subjectType}
              onChange={(e) => setFormData((p) => ({ ...p, subjectType: e.target.value }))}
              options={SUBJECT_TYPES.map((t) => ({ value: t, label: t }))}
            />
            <FormInput
              label="Credits"
              type="number"
              min="1"
              max="6"
              value={formData.credits}
              onChange={(e) => setFormData((p) => ({ ...p, credits: e.target.value }))}
            />
            <FormInput
              label="Lecture Hrs/Wk"
              type="number"
              min="0"
              max="10"
              value={formData.weeklyLectureHours}
              onChange={(e) => setFormData((p) => ({ ...p, weeklyLectureHours: e.target.value }))}
            />
            <FormInput
              label="Practical Hrs/Wk"
              type="number"
              min="0"
              max="10"
              value={formData.practicalHours}
              onChange={(e) => setFormData((p) => ({ ...p, practicalHours: e.target.value }))}
            />
          </div>

          <SelectInput
            label="Assigned Faculty"
            value={formData.assignedFaculty}
            onChange={(e) => setFormData((p) => ({ ...p, assignedFaculty: e.target.value }))}
            placeholder="Unassigned"
            options={facultyList.map((f) => ({ value: f._id || f.id, label: `${f.name} (${f.erpId})` }))}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Subject'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Assign Faculty Modal */}
      <Modal
        isOpen={!!assignTarget}
        onClose={() => setAssignTarget(null)}
        title={`Assign Faculty • ${assignTarget?.code}`}
        maxWidth="sm"
      >
        <form onSubmit={handleAssignFaculty} className="space-y-4">
          <SelectInput
            label="Select Faculty Member"
            value={selectedFacultyId}
            onChange={(e) => setSelectedFacultyId(e.target.value)}
            placeholder="Unassigned"
            options={facultyList.map((f) => ({ value: f._id || f.id, label: `${f.name} (${f.department})` }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" size="sm" onClick={() => setAssignTarget(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              Assign Faculty
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Subject"
        message={`Delete "${deleteTarget?.code} ${deleteTarget?.name}"?`}
        confirmText="Delete"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

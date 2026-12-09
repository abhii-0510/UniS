import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { CalendarClock, Plus, AlertTriangle, CheckCircle2, AlertCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { Modal } from '../../shared/ui/Modal'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { WeeklyCalendarGrid } from '../../shared/ui/WeeklyCalendarGrid'
import {
  timetableApi,
  academicYearsApi,
  programsApi,
  semestersApi,
  subjectsApi,
  facultyApi,
  classroomsApi,
} from '../../services/api'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function TimetablePage() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<any[]>([])
  const [years, setYears] = useState<any[]>([])
  const [programs, setPrograms] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [facultyList, setFacultyList] = useState<any[]>([])
  const [classrooms, setClassrooms] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Filters
  const [progFilter, setProgFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [facultyFilter, setFacultyFilter] = useState('')
  const [roomFilter, setRoomFilter] = useState('')

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [conflictAlert, setConflictAlert] = useState<string | null>(null)
  const [conflictClearMsg, setConflictClearMsg] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    academicYear: '',
    program: '',
    semester: '',
    section: 'CS-3A',
    subject: '',
    faculty: '',
    classroom: '',
    weekday: 'Monday',
    startTime: '09:00',
    endTime: '10:00',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [ttRes, ayRes, progRes, semRes, subRes, facRes, roomRes] = await Promise.all([
        timetableApi.list({
          program: progFilter,
          semester: semFilter,
          section: sectionFilter,
          faculty: facultyFilter,
          classroom: roomFilter,
          status: 'active',
        }),
        academicYearsApi.list(),
        programsApi.list(),
        semestersApi.list(),
        subjectsApi.list(),
        facultyApi.list(),
        classroomsApi.list(),
      ])
      if (ttRes.success) setEntries(ttRes.data)
      if (ayRes.success) setYears(ayRes.data)
      if (progRes.success) setPrograms(progRes.data)
      if (semRes.success) setSemesters(semRes.data)
      if (subRes.success) setSubjects(subRes.data)
      if (facRes.success) setFacultyList(facRes.data)
      if (roomRes.success) setClassrooms(roomRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load timetable')
    } finally {
      setIsLoading(false)
    }
  }, [progFilter, semFilter, sectionFilter, facultyFilter, roomFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreateModal = () => {
    setEditingEntry(null)
    setConflictAlert(null)
    setConflictClearMsg(null)
    const activeAy = years.find((y) => y.isActive) || years[0]
    const defProg = programs[0]
    const defSem = semesters.find((s) => (s.program?._id || s.program) === (defProg?._id || defProg?.id)) || semesters[0]
    const defSub = subjects[0]
    setFormData({
      academicYear: activeAy?._id || '',
      program: defProg?._id || '',
      semester: defSem?._id || '',
      section: 'CS-3A',
      subject: defSub?._id || '',
      faculty: defSub?.assignedFaculty?._id || facultyList[0]?._id || '',
      classroom: classrooms[0]?._id || '',
      weekday: 'Monday',
      startTime: '14:00',
      endTime: '15:00',
    })
    setIsModalOpen(true)
  }

  const openEditModal = (entry: any) => {
    setEditingEntry(entry)
    setConflictAlert(null)
    setConflictClearMsg(null)
    setFormData({
      academicYear: entry.academicYear?._id || entry.academicYear || '',
      program: entry.program?._id || entry.program || '',
      semester: entry.semester?._id || entry.semester || '',
      section: entry.section || 'CS-3A',
      subject: entry.subject?._id || entry.subject || '',
      faculty: entry.faculty?._id || entry.faculty || '',
      classroom: entry.classroom?._id || entry.classroom || '',
      weekday: entry.weekday || 'Monday',
      startTime: entry.startTime || '09:00',
      endTime: entry.endTime || '10:00',
    })
    setIsModalOpen(true)
  }

  const handleDryRunCheck = async () => {
    setConflictAlert(null)
    setConflictClearMsg(null)
    try {
      const res = await timetableApi.checkConflicts({
        ...formData,
        excludeEntryId: editingEntry?._id || editingEntry?.id,
      })
      if (res.data?.hasConflict) {
        setConflictAlert(res.data.message)
      } else {
        setConflictClearMsg('No classroom, faculty, or section conflicts detected for this time slot.')
      }
    } catch (err: any) {
      setConflictAlert(err.response?.data?.message || 'Validation error')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setConflictAlert(null)
    setConflictClearMsg(null)
    try {
      if (editingEntry) {
        await timetableApi.update(editingEntry._id || editingEntry.id, formData)
        toast.success('Timetable entry updated')
      } else {
        await timetableApi.create(formData)
        toast.success('Class slot scheduled successfully')
      }
      setIsModalOpen(false)
      loadData()
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Scheduling conflict or invalid period'
      setConflictAlert(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await timetableApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Timetable slot removed')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete entry')
    } finally {
      setIsSubmitting(false)
    }
  }

  const SECTION_OPTIONS = [
    'CS-3A', 'CS-3B', 'CS-3C', 'CS-3D', 'CS-3E', 'CS-3F', 'CS-3G',
    'CS-5A', 'CS-5B', 'CS-5C', 'CS-5D', 'CS-5E', 'CS-5F',
    'CS-7A', 'CS-7B', 'CS-7C', 'BT-3A',
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Weekly Timetable"
        subtitle="Schedule lectures across programs, faculty, and classrooms with authoritative conflict prevention."
        badge={`${entries.length} Active Slots`}
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton
              size="sm"
              onClick={() => navigate('/admin/conflicts')}
              icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
            >
              Conflict Audit
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={openCreateModal} icon={<Plus className="w-4 h-4" />}>
              Schedule Lecture
            </PrimaryButton>
          </div>
        }
      />

      {/* Multi-Facet Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <SelectInput
            value={progFilter}
            onChange={(e) => setProgFilter(e.target.value)}
            placeholder="All Programs"
            options={programs.map((p) => ({ value: p._id || p.id, label: `${p.code}` }))}
          />
          <SelectInput
            value={semFilter}
            onChange={(e) => setSemFilter(e.target.value)}
            placeholder="All Semesters"
            options={semesters.map((s) => ({ value: s._id || s.id, label: s.name }))}
          />
          <SelectInput
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            placeholder="All Sections"
            options={SECTION_OPTIONS.map((sec) => ({ value: sec, label: sec }))}
          />
          <SelectInput
            value={facultyFilter}
            onChange={(e) => setFacultyFilter(e.target.value)}
            placeholder="All Faculty"
            options={facultyList.map((f) => ({ value: f._id || f.id, label: f.name }))}
          />
          <SelectInput
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            placeholder="All Classrooms"
            options={classrooms.map((c) => ({ value: c._id || c.id, label: `${c.roomNumber}` }))}
          />
        </div>
      </GlassCard>

      {/* Weekly Calendar Grid */}
      <WeeklyCalendarGrid
        entries={entries}
        isLoading={isLoading}
        onEdit={openEditModal}
        onDelete={(slot) => setDeleteTarget(slot)}
      />

      {/* Schedule / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingEntry ? 'Edit Timetable Slot' : 'Schedule New Lecture Slot'}
        description="Backend checks classroom double-booking, faculty clashes, section overlaps, and academic period validity."
        maxWidth="xl"
      >
        {conflictAlert && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold block">Scheduling Conflict Detected</strong>
              <span>{conflictAlert}</span>
            </div>
          </div>
        )}
        {conflictClearMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{conflictClearMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Academic Year"
              value={formData.academicYear}
              onChange={(e) => setFormData((p) => ({ ...p, academicYear: e.target.value }))}
              options={years.map((y) => ({ value: y._id || y.id, label: `${y.name} (${y.status})` }))}
              required
            />
            <SelectInput
              label="Program"
              value={formData.program}
              onChange={(e) => setFormData((p) => ({ ...p, program: e.target.value }))}
              options={programs.map((p) => ({ value: p._id || p.id, label: `${p.code} • ${p.name}` }))}
              required
            />
            <SelectInput
              label="Semester"
              value={formData.semester}
              onChange={(e) => setFormData((p) => ({ ...p, semester: e.target.value }))}
              options={semesters.map((s) => ({ value: s._id || s.id, label: `${s.name}` }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Subject"
              value={formData.subject}
              onChange={(e) => {
                const sub = subjects.find((s) => (s._id || s.id) === e.target.value)
                setFormData((p) => ({
                  ...p,
                  subject: e.target.value,
                  faculty: sub?.assignedFaculty?._id || p.faculty,
                }))
              }}
              options={subjects.map((s) => ({ value: s._id || s.id, label: `${s.code} • ${s.name}` }))}
              required
            />
            <SelectInput
              label="Faculty Member"
              value={formData.faculty}
              onChange={(e) => setFormData((p) => ({ ...p, faculty: e.target.value }))}
              options={facultyList.map((f) => ({ value: f._id || f.id, label: f.name }))}
              required
            />
            <FormInput
              label="Section"
              value={formData.section}
              onChange={(e) => setFormData((p) => ({ ...p, section: e.target.value.toUpperCase() }))}
              placeholder="CS-3A"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <SelectInput
              label="Classroom"
              value={formData.classroom}
              onChange={(e) => setFormData((p) => ({ ...p, classroom: e.target.value }))}
              options={classrooms.map((c) => ({ value: c._id || c.id, label: `${c.roomNumber} (${c.roomType})` }))}
              required
            />
            <SelectInput
              label="Day of Week"
              value={formData.weekday}
              onChange={(e) => setFormData((p) => ({ ...p, weekday: e.target.value }))}
              options={WEEKDAYS.map((d) => ({ value: d, label: d }))}
              required
            />
            <FormInput
              label="Start Time"
              type="time"
              value={formData.startTime}
              onChange={(e) => setFormData((p) => ({ ...p, startTime: e.target.value }))}
              required
            />
            <FormInput
              label="End Time"
              type="time"
              value={formData.endTime}
              onChange={(e) => setFormData((p) => ({ ...p, endTime: e.target.value }))}
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={handleDryRunCheck}>
              Pre-check Conflicts
            </SecondaryButton>
            <div className="flex items-center gap-2">
              <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
                {editingEntry ? 'Save Slot' : 'Create Timetable Slot'}
              </PrimaryButton>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Remove Timetable Slot"
        message={`Remove ${deleteTarget?.subject?.code} on ${deleteTarget?.weekday} (${deleteTarget?.startTime}–${deleteTarget?.endTime})?`}
        confirmText="Remove Slot"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

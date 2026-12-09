import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Layers, Plus, Edit2, Trash2, Eye, MapPin, Users, Compass } from 'lucide-react'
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
import { classroomsApi } from '../../services/api'
import { useSystemConfig } from '../system/SystemConfigContext'

const ROOM_TYPES = ['Lecture Hall', 'Laboratory', 'Seminar Hall', 'Tutorial Room', 'Computer Lab', 'Workshop']

export function ClassroomsManagement() {
  const { config } = useSystemConfig()
  const navigate = useNavigate()
  const [classrooms, setClassrooms] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    roomNumber: '',
    building: '',
    floor: '',
    capacity: '',
    roomType: 'Lecture Hall',
    facilities: '',
    geofenceRadius: '40',
    latitude: '',
    longitude: '',
    status: 'available',
  })

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await classroomsApi.list({ roomType: typeFilter, status: statusFilter, search })
      if (res.success) setClassrooms(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load classrooms')
    } finally {
      setIsLoading(false)
    }
  }, [typeFilter, statusFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setFormData({
      roomNumber: '',
      building: '',
      floor: '',
      capacity: '',
      roomType: 'Lecture Hall',
      facilities: '',
      geofenceRadius: '40',
      latitude: '',
      longitude: '',
      status: 'available',
    })
    setIsModalOpen(true)
  }

  const openEdit = (room: any) => {
    setEditing(room)
    setFormData({
      roomNumber: room.roomNumber || '',
      building: room.building || '',
      floor: room.floor || '',
      capacity: String(room.capacity ?? ''),
      roomType: room.roomType || 'Lecture Hall',
      facilities: Array.isArray(room.facilities) ? room.facilities.join(', ') : '',
      geofenceRadius: String(Math.min(40, Number(room.geofenceRadius ?? 40))),
      latitude: String(room.latitude ?? config.defaultCampusLatitude),
      longitude: String(room.longitude ?? config.defaultCampusLongitude),
      status: room.status || 'available',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const payload = {
        ...formData,
        capacity: Number(formData.capacity),
        geofenceRadius: Number(formData.geofenceRadius),
        latitude: Number(formData.latitude),
        longitude: Number(formData.longitude),
      }
      if (editing) {
        await classroomsApi.update(editing._id || editing.id, payload)
        toast.success('Classroom updated')
      } else {
        await classroomsApi.create(payload)
        toast.success('Classroom created')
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
      await classroomsApi.remove(deleteTarget._id || deleteTarget.id)
      toast.success('Classroom deleted')
      setDeleteTarget(null)
      loadData()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Cannot delete classroom')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classroom & Facility Hub"
        subtitle="Manage lecture halls, computer labs, capacities, facilities, and geofence coordinates."
        badge={`${classrooms.length} Rooms`}
        actions={
          <PrimaryButton size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Add Classroom
          </PrimaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SearchInput
            placeholder="Search room number or building..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
          <SelectInput
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            placeholder="All Room Types"
            options={ROOM_TYPES.map((t) => ({ value: t, label: t }))}
          />
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'available', label: 'Available' },
              { value: 'occupied', label: 'Occupied' },
              { value: 'maintenance', label: 'Maintenance' },
            ]}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : classrooms.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-8 h-8 text-slate-400" />}
          title="No classrooms found"
          action={{ label: 'Add Classroom', onClick: openCreate, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {classrooms.map((c) => {
            const id = c._id || c.id
            return (
              <GlassCard key={id} className="p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-sm font-mono">
                      {c.roomNumber}
                    </div>
                    <StatusBadge
                      status={c.status}
                      variant={c.status === 'available' ? 'active' : c.status === 'occupied' ? 'live' : 'warning'}
                    />
                  </div>

                  <h4 className="text-sm font-bold text-[#172033]">{c.building}</h4>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {c.roomType} • {c.floor}
                  </p>

                  <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-[#64748B]">
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400" /> Capacity
                      </span>
                      <span className="font-bold text-[#172033]">{c.capacity} seats</span>
                    </div>
                    <div className="flex items-center justify-between text-[#64748B]">
                      <span className="flex items-center gap-1">
                        <Compass className="w-3 h-3 text-blue-500" /> Geofence Prep
                      </span>
                      <span className="font-semibold text-[#172033]">{c.geofenceRadius}m</span>
                    </div>
                  </div>

                  {Array.isArray(c.facilities) && c.facilities.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3">
                      {c.facilities.slice(0, 4).map((fac: string, idx: number) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-[#64748B]"
                        >
                          {fac}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => navigate(`/admin/classrooms/${id}`)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    <Eye className="w-3.5 h-3.5" /> Schedule
                  </button>
                  <div className="flex items-center gap-1">
                    <button onClick={() => openEdit(c)} className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => setDeleteTarget(c)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50">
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
        title={editing ? `Edit Room ${editing.roomNumber}` : 'Add New Classroom'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormInput
              label="Room Number"
              value={formData.roomNumber}
              onChange={(e) => setFormData((p) => ({ ...p, roomNumber: e.target.value.toUpperCase() }))}
              placeholder="e.g. A-204"
              required
            />
            <FormInput
              label="Building / Block"
              value={formData.building}
              onChange={(e) => setFormData((p) => ({ ...p, building: e.target.value }))}
              required
            />
            <FormInput
              label="Floor"
              value={formData.floor}
              onChange={(e) => setFormData((p) => ({ ...p, floor: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Room Type"
              value={formData.roomType}
              onChange={(e) => setFormData((p) => ({ ...p, roomType: e.target.value }))}
              options={ROOM_TYPES.map((t) => ({ value: t, label: t }))}
            />
            <FormInput
              label="Seating Capacity"
              type="number"
              min="5"
              value={formData.capacity}
              onChange={(e) => setFormData((p) => ({ ...p, capacity: e.target.value }))}
            />
            <SelectInput
              label="Availability Status"
              value={formData.status}
              onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'available', label: 'Available' },
                { value: 'occupied', label: 'Occupied' },
                { value: 'maintenance', label: 'Maintenance' },
              ]}
            />
          </div>

          <FormInput
            label="Facilities (comma-separated)"
            value={formData.facilities}
            onChange={(e) => setFormData((p) => ({ ...p, facilities: e.target.value }))}
            placeholder="Projector, Smart Board, AC, Wi-Fi"
          />

          <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Classroom GPS Geofence (Max 40m)
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData((p) => ({
                    ...p,
                    latitude: String(config.defaultCampusLatitude),
                    longitude: String(config.defaultCampusLongitude),
                    geofenceRadius: '40',
                  }))
                }
                className="text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Use {config.universityShortName} Campus Coords
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <FormInput
                label="Latitude"
                placeholder="30.3860"
                value={formData.latitude}
                onChange={(e) => setFormData((p) => ({ ...p, latitude: e.target.value }))}
              />
              <FormInput
                label="Longitude"
                placeholder="77.9410"
                value={formData.longitude}
                onChange={(e) => setFormData((p) => ({ ...p, longitude: e.target.value }))}
              />
              <FormInput
                label="Radius (m, max 40m)"
                type="number"
                min="5"
                max="40"
                value={formData.geofenceRadius}
                onChange={(e) => {
                  const val = Math.min(40, Math.max(5, Number(e.target.value) || 40))
                  setFormData((p) => ({ ...p, geofenceRadius: e.target.value === '' ? '' : String(val) }))
                }}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Classroom'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Classroom"
        message={`Delete classroom "${deleteTarget?.roomNumber}"? Blocked if active timetable classes are scheduled here.`}
        confirmText="Delete"
        isDestructive
        isLoading={isSubmitting}
      />
    </div>
  )
}

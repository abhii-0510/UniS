import React, { useState, useEffect, useRef } from 'react'
import { Modal } from '../../../shared/ui/Modal'
import { FormInput } from '../../../shared/ui/FormInput'
import { SelectInput } from '../../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../../shared/ui/Buttons'
import { attendanceApi, usersApi } from '../../../services/api'
import { analyzeFaceFromVideo } from '../../../shared/attendance'
import { AlertCircle, Camera, Lock, RotateCcw, ScanFace } from 'lucide-react'
import toast from 'react-hot-toast'

export interface EditUserModalProps {
  isOpen: boolean
  user: any | null
  onClose: () => void
  onUserUpdated?: (user: any) => void
}

export function EditUserModal({ isOpen, user, onClose, onUserUpdated }: EditUserModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    department: '',
    semester: '1',
    phone: '',
    role: 'student',
    status: 'active',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [faceStatus, setFaceStatus] = useState<{ enrolled: boolean; enrolledAt?: string | null } | null>(null)
  const [faceBusy, setFaceBusy] = useState(false)
  const [adminCamOpen, setAdminCamOpen] = useState(false)
  const adminVideoRef = useRef<HTMLVideoElement | null>(null)
  const adminStreamRef = useRef<MediaStream | null>(null)

  const stopAdminCamera = () => {
    if (adminStreamRef.current) {
      adminStreamRef.current.getTracks().forEach((t) => t.stop())
      adminStreamRef.current = null
    }
    if (adminVideoRef.current) adminVideoRef.current.srcObject = null
    setAdminCamOpen(false)
  }

  useEffect(() => {
    if (user && isOpen) {
      setFormData({
        name: user.name || '',
        department: user.department || 'Computer Science & Engineering',
        semester: String(user.semester || '1'),
        phone: user.phone || '',
        role: user.role || 'student',
        status: user.status || 'active',
      })
      if (user.role === 'student') {
        const uid = user._id || user.id
        attendanceApi
          .adminGetFaceStatus(uid)
          .then((res) => {
            if (res.success) setFaceStatus(res.data)
          })
          .catch(() => setFaceStatus(null))
      } else {
        setFaceStatus(null)
      }
    }
    return () => stopAdminCamera()
  }, [user, isOpen])

  const handleResetFaceId = async () => {
    if (!user) return
    setFaceBusy(true)
    try {
      const uid = user._id || user.id
      const res = await attendanceApi.adminResetFace(uid)
      if (res.success) {
        setFaceStatus(res.data)
        toast.success('Student Face ID reset. Student can now register a new Face ID once.')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reset Face ID')
    } finally {
      setFaceBusy(false)
    }
  }

  const handleStartAdminFaceCam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error('Camera API requires HTTPS on LAN or localhost.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      adminStreamRef.current = stream
      setAdminCamOpen(true)
      requestAnimationFrame(() => {
        if (adminVideoRef.current) {
          adminVideoRef.current.srcObject = stream
          adminVideoRef.current.play().catch(() => {})
        }
      })
    } catch (err: any) {
      toast.error(err?.message || 'Unable to start camera')
    }
  }

  const handleAdminCaptureFace = async () => {
    if (!user || !adminVideoRef.current) return
    setFaceBusy(true)
    try {
      const analyzed = await analyzeFaceFromVideo(adminVideoRef.current)
      if (!analyzed.faceDetected) {
        toast.error(analyzed.reason || 'No clear face detected in camera guide.')
        return
      }
      const uid = user._id || user.id
      const res = await attendanceApi.adminUpdateFace(uid, {
        descriptor: analyzed.descriptor,
        snapshot: analyzed.snapshot,
      })
      if (res.success) {
        setFaceStatus(res.data)
        stopAdminCamera()
        toast.success('Student Face ID updated by Admin!')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update Face ID')
    } finally {
      setFaceBusy(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setError(null)

    setIsLoading(true)
    try {
      const userId = user._id || user.id
      const res = await usersApi.updateUser(userId, formData)
      if (res.success && res.user) {
        onUserUpdated && onUserUpdated(res.user)
        onClose()
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to update user.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit University User"
      description={`Update account details for ${user?.erpId || 'User'}`}
      maxWidth="md"
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormInput
          label="Full Name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <SelectInput
            label="Department"
            name="department"
            value={formData.department}
            onChange={handleChange}
            options={[
              { value: 'Computer Science & Engineering', label: 'Computer Science (CSE)' },
              { value: 'Information Technology', label: 'Information Tech (IT)' },
              { value: 'Mechanical Engineering', label: 'Mechanical Engg (ME)' },
              { value: 'Electronics & Communication', label: 'Electronics (ECE)' },
              { value: 'Management & Business Studies', label: 'Management (DOMS)' },
            ]}
          />

          <SelectInput
            label="Role"
            name="role"
            value={formData.role}
            onChange={handleChange}
            options={[
              { value: 'student', label: 'Student' },
              { value: 'faculty', label: 'Faculty' },
              { value: 'admin', label: 'Admin' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormInput
            label="Phone"
            name="phone"
            value={formData.phone}
            onChange={handleChange}
          />

          <SelectInput
            label="Account Status"
            name="status"
            value={formData.status}
            onChange={handleChange}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
        </div>

        {/* Admin-Only Biometric Face ID Control */}
        {(formData.role === 'student' || user?.role === 'student') && (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#172033]">
                <ScanFace className="w-4 h-4 text-sky-600" />
                Face ID Biometric (Admin Override)
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  faceStatus?.enrolled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {faceStatus?.enrolled ? (
                  <>
                    <Lock className="w-3 h-3" /> Enrolled
                  </>
                ) : (
                  'Not Enrolled'
                )}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Students can register Face ID once only. As Admin, you can replace or reset their template below.
            </p>

            {adminCamOpen && (
              <div className="rounded-xl overflow-hidden bg-slate-950 aspect-[4/3] max-h-44 relative">
                <video ref={adminVideoRef} autoPlay muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!adminCamOpen ? (
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={handleStartAdminFaceCam}
                  icon={<Camera className="w-3.5 h-3.5" />}
                >
                  {faceStatus?.enrolled ? 'Replace Face ID via Camera' : 'Enroll Face ID via Camera'}
                </SecondaryButton>
              ) : (
                <>
                  <PrimaryButton type="button" size="sm" isLoading={faceBusy} onClick={handleAdminCaptureFace}>
                    Save New Face ID
                  </PrimaryButton>
                  <SecondaryButton type="button" size="sm" onClick={stopAdminCamera}>
                    Cancel Camera
                  </SecondaryButton>
                </>
              )}
              {faceStatus?.enrolled && (
                <SecondaryButton
                  type="button"
                  size="sm"
                  isLoading={faceBusy}
                  onClick={handleResetFaceId}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Reset Face ID
                </SecondaryButton>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <SecondaryButton type="button" onClick={() => { stopAdminCamera(); onClose() }} disabled={isLoading} size="sm">
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" isLoading={isLoading} size="sm">
            Save Changes
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  )
}

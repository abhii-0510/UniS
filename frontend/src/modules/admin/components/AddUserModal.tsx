import React, { useState } from 'react'
import { Modal } from '../../../shared/ui/Modal'
import { FormInput } from '../../../shared/ui/FormInput'
import { SelectInput } from '../../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../../shared/ui/Buttons'
import { usersApi } from '../../../services/api'
import { AlertCircle } from 'lucide-react'

export interface AddUserModalProps {
  isOpen: boolean
  onClose: () => void
  onUserCreated?: (user: any) => void
}

export function AddUserModal({ isOpen, onClose, onUserCreated }: AddUserModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    erpId: '',
    email: '',
    password: '',
    role: 'student',
    department: '',
    semester: '',
    phone: '',
    status: 'active',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!formData.name || !formData.erpId || !formData.email) {
      setError('Name, ERP ID and Email are required.')
      return
    }

    setIsLoading(true)
    try {
      const res = await usersApi.createUser(formData)
      if (res.success && res.user) {
        onUserCreated && onUserCreated(res.user)
        onClose()
        setFormData({
          name: '',
          erpId: '',
          email: '',
          password: '',
          role: 'student',
          department: '',
          semester: '',
          phone: '',
          status: 'active',
        })
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create user.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create New University User"
      description="Add a student, faculty member, or staff account to the university directory."
      maxWidth="lg"
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormInput
            label="Full Name"
            name="name"
            placeholder="Enter full name"
            value={formData.name}
            onChange={handleChange}
            required
          />

          <FormInput
            label="ERP ID"
            name="erpId"
            placeholder="Enter ERP ID"
            value={formData.erpId}
            onChange={handleChange}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormInput
            label="University Email"
            type="email"
            name="email"
            placeholder="Enter university email"
            value={formData.email}
            onChange={handleChange}
            required
          />

          <FormInput
            label="Initial Password"
            name="password"
            isPassword
            placeholder="Set initial account password"
            value={formData.password}
            onChange={handleChange}
            required
          />
        </div>

        <FormInput
          label="Phone Number"
          name="phone"
          placeholder="Enter mobile number (optional)"
          value={formData.phone}
          onChange={handleChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <SelectInput
            label="Role"
            name="role"
            value={formData.role}
            onChange={handleChange}
            options={[
              { value: 'student', label: 'Student' },
              { value: 'faculty', label: 'Faculty / Professor' },
              { value: 'admin', label: 'Administrator' },
            ]}
          />

          <SelectInput
            label="Department"
            name="department"
            placeholder="Select Department"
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
        </div>

        {formData.role === 'student' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormInput
              label="Semester"
              type="number"
              name="semester"
              min="1"
              max="8"
              value={formData.semester}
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
              ]}
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <SecondaryButton type="button" onClick={onClose} disabled={isLoading} size="sm">
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" isLoading={isLoading} size="sm">
            Create User Account
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  )
}

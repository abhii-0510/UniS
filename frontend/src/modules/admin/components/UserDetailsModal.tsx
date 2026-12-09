import { Modal } from '../../../shared/ui/Modal'
import { StatusBadge } from '../../../shared/ui/StatusBadge'
import { UserAvatar } from '../../../shared/ui/UserAvatar'
import { SecondaryButton } from '../../../shared/ui/Buttons'
import { Mail, Phone, Building2, Calendar, ShieldCheck, GraduationCap } from 'lucide-react'

export interface UserDetailsModalProps {
  isOpen: boolean
  user: any | null
  onClose: () => void
  onEdit?: () => void
}

export function UserDetailsModal({ isOpen, user, onClose, onEdit }: UserDetailsModalProps) {
  if (!user) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="User Information & Audit Card"
      maxWidth="md"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80">
          <UserAvatar
            name={user.name}
            image={user.profileImage}
            role={user.role}
            size="lg"
          />
          <div>
            <h4 className="text-base font-bold text-[#172033]">{user.name}</h4>
            <p className="text-xs font-mono text-emerald-700 font-semibold">{user.erpId}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <StatusBadge status={user.role} variant={user.role} />
              <StatusBadge status={user.status} variant={user.status} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white border border-slate-200/70">
            <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
              <Mail className="w-3.5 h-3.5 text-slate-400" /> University Email
            </span>
            <span className="font-semibold text-[#172033]">{user.email}</span>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200/70">
            <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
              <Phone className="w-3.5 h-3.5 text-slate-400" /> Phone
            </span>
            <span className="font-semibold text-[#172033]">{user.phone || 'Not provided'}</span>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200/70">
            <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400" /> Department
            </span>
            <span className="font-semibold text-[#172033]">{user.department}</span>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200/70">
            <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400" /> Semester / Program
            </span>
            <span className="font-semibold text-[#172033]">
              {user.role === 'student' ? `Semester ${user.semester || 1}` : 'Faculty Member'}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-[#64748B] flex items-center justify-between">
          <span>Registered: {new Date(user.createdAt || Date.now()).toLocaleDateString()}</span>
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> University Directory Verified
          </span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          {onEdit && (
            <SecondaryButton size="sm" onClick={onEdit}>
              Edit User Details
            </SecondaryButton>
          )}
          <SecondaryButton size="sm" onClick={onClose}>
            Close
          </SecondaryButton>
        </div>
      </div>
    </Modal>
  )
}

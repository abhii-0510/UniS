import { useState, useEffect, useCallback } from 'react'
import {
  UserPlus,
  MoreVertical,
  Edit2,
  Trash2,
  Eye,
  Power,
  RefreshCw,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SearchInput } from '../../shared/ui/SearchInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { UserAvatar } from '../../shared/ui/UserAvatar'
import { Pagination } from '../../shared/ui/Pagination'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { AddUserModal } from './components/AddUserModal'
import { EditUserModal } from './components/EditUserModal'
import { UserDetailsModal } from './components/UserDetailsModal'
import { usersApi } from '../../services/api'
import { useDebounce } from '../../shared/utils/useDebounce'

export function UserManagement() {
  const [users, setUsers] = useState<any[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 })
  const [isLoading, setIsLoading] = useState(true)

  // Filters
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [roleFilter, setRoleFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<any | null>(null)
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<any | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null)

  const fetchUsers = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await usersApi.listUsers({
        search: debouncedSearch,
        role: roleFilter,
        department: deptFilter,
        status: statusFilter,
        page: pagination.page,
        limit: pagination.limit,
      })
      if (res.success) {
        setUsers(res.users)
        setPagination(res.pagination)
      }
    } catch (err) {
      console.error('Failed to fetch users:', err)
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch, roleFilter, deptFilter, statusFilter, pagination.page, pagination.limit])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleToggleStatus = async (user: any) => {
    const id = user._id || user.id
    try {
      const res = await usersApi.toggleStatus(id)
      if (res.success) {
        setUsers((prev) =>
          prev.map((u) => ((u._id || u.id) === id ? { ...u, status: res.user.status } : u))
        )
      }
    } catch (err) {
      console.error('Toggle status failed:', err)
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteConfirmUser) return
    setIsDeleting(true)
    const id = deleteConfirmUser._id || deleteConfirmUser.id
    try {
      const res = await usersApi.deleteUser(id)
      if (res.success) {
        setUsers((prev) => prev.filter((u) => (u._id || u.id) !== id))
        setDeleteConfirmUser(null)
      }
    } catch (err) {
      console.error('Delete failed:', err)
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage and configure university students, faculty, and administrative staff accounts."
        badge={`${pagination.total} Accounts`}
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton
              size="sm"
              onClick={fetchUsers}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              onClick={() => setIsAddOpen(true)}
              icon={<UserPlus className="w-4 h-4 mr-1" />}
            >
              Add User
            </PrimaryButton>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <SearchInput
              placeholder="Search by name, email, or ERP ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPagination((p) => ({ ...p, page: 1 }))
              }}
              onClear={() => setSearch('')}
            />
          </div>

          <SelectInput
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value)
              setPagination((p) => ({ ...p, page: 1 }))
            }}
            options={[
              { value: '', label: 'All Roles' },
              { value: 'student', label: 'Students' },
              { value: 'faculty', label: 'Faculty' },
              { value: 'admin', label: 'Admins' },
            ]}
          />

          <SelectInput
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value)
              setPagination((p) => ({ ...p, page: 1 }))
            }}
            options={[
              { value: '', label: 'All Departments' },
              { value: 'Computer Science & Engineering', label: 'Computer Science' },
              { value: 'Information Technology', label: 'Information Tech' },
              { value: 'Mechanical Engineering', label: 'Mechanical Engg' },
              { value: 'Electronics & Communication', label: 'Electronics' },
            ]}
          />

          <SelectInput
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPagination((p) => ({ ...p, page: 1 }))
            }}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
        </div>
      </GlassCard>

      {/* Users Data Table */}
      <div className="rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm text-[#172033]">
            <thead className="bg-slate-50/90 text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-slate-200/70">
              <tr>
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">ERP ID</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Semester</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                    Loading users directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                    No users found matching current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const id = u._id || u.id
                  return (
                    <tr key={id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={u.name}
                            image={u.profileImage}
                            role={u.role}
                            size="sm"
                          />
                          <div>
                            <div className="font-bold text-[#172033]">{u.name}</div>
                            <div className="text-[11px] text-[#64748B]">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-emerald-800">
                        {u.erpId}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={u.role} variant={u.role} />
                      </td>
                      <td className="px-5 py-3.5 text-[#64748B] max-w-[180px] truncate">
                        {u.department}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-600">
                        {u.role === 'student' ? `Sem ${u.semester || 1}` : '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={u.status} variant={u.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right relative">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              setSelectedUser(u)
                              setIsDetailsOpen(true)
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                            title="View details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => {
                              setSelectedUser(u)
                              setIsEditOpen(true)
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                            title="Edit user"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleToggleStatus(u)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                            title={u.status === 'active' ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => setDeleteConfirmUser(u)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title="Delete user"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-slate-100 bg-white/50">
          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.pages}
            totalItems={pagination.total}
            itemsPerPage={pagination.limit}
            onPageChange={(page) => setPagination((p) => ({ ...p, page }))}
          />
        </div>
      </div>

      {/* Add User Modal */}
      <AddUserModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onUserCreated={(newUser) => {
          setUsers((prev) => [newUser, ...prev])
          setPagination((p) => ({ ...p, total: p.total + 1 }))
        }}
      />

      {/* Edit User Modal */}
      <EditUserModal
        isOpen={isEditOpen}
        user={selectedUser}
        onClose={() => {
          setIsEditOpen(false)
          setSelectedUser(null)
        }}
        onUserUpdated={(updated) => {
          const id = updated._id || updated.id
          setUsers((prev) => prev.map((u) => ((u._id || u.id) === id ? updated : u)))
        }}
      />

      {/* User Details Modal */}
      <UserDetailsModal
        isOpen={isDetailsOpen}
        user={selectedUser}
        onClose={() => {
          setIsDetailsOpen(false)
          setSelectedUser(null)
        }}
        onEdit={() => {
          setIsDetailsOpen(false)
          setIsEditOpen(true)
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={!!deleteConfirmUser}
        onClose={() => setDeleteConfirmUser(null)}
        onConfirm={handleDeleteUser}
        title="Delete User Account"
        message={`Are you sure you want to permanently remove ${deleteConfirmUser?.name} (${deleteConfirmUser?.erpId})? This action cannot be undone.`}
        confirmText="Delete Account"
        isDestructive
        isLoading={isDeleting}
      />
    </div>
  )
}

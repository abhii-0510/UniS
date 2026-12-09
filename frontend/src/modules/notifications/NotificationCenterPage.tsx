import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  CheckCheck,
  Archive,
  Trash2,
  Search,
  ExternalLink,
  Sliders,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import { useAuth } from '../auth/AuthContext'
import { useNotifications } from './NotificationContext'
import { notificationsApi } from '../../services/api'
import { getNotificationCategoryMeta, formatRelativeTime } from './notificationMeta'

export function NotificationCenterPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role === 'employee' ? 'faculty' : user?.role || 'student'
  const { unreadCount, markAsRead, markAllAsRead, archiveNotification, deleteNotification, clearHistory } =
    useNotifications()

  const [items, setItems] = useState<any[]>([])
  const [selected, setSelected] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const [category, setCategory] = useState('ALL')
  const [readFilter, setReadFilter] = useState<'ALL' | 'false' | 'true'>('ALL')
  const [showArchived, setShowArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)

  const loadList = async () => {
    setLoading(true)
    try {
      const res = await notificationsApi.list({
        category: category === 'ALL' ? undefined : category,
        read: readFilter === 'ALL' ? undefined : readFilter,
        archived: showArchived ? 'true' : 'false',
        search: search.trim() || undefined,
        sort,
        limit: 50,
      })
      if (res.success) {
        setItems(res.data || [])
        if (res.data?.length > 0 && !selected) {
          setSelected(res.data[0])
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadList()
  }, [category, readFilter, showArchived, search, sort])

  const handleSelect = async (n: any) => {
    setSelected(n)
    const id = n._id || n.id
    if (!n.readAt) {
      await markAsRead(id)
      setItems((prev) =>
        prev.map((x) => ((x._id || x.id) === id ? { ...x, readAt: new Date().toISOString() } : x))
      )
    }
  }

  const handleMarkAll = async () => {
    await markAllAsRead()
    toast.success('All notifications marked as read')
    loadList()
  }

  const handleArchive = async (id: string) => {
    await archiveNotification(id)
    toast.success('Notification archived')
    if ((selected?._id || selected?.id) === id) setSelected(null)
    loadList()
  }

  const handleDelete = async (id: string) => {
    await deleteNotification(id)
    toast.success('Notification deleted')
    if ((selected?._id || selected?.id) === id) setSelected(null)
    loadList()
  }

  const handleClearAll = async () => {
    await clearHistory()
    setClearConfirmOpen(false)
    setItems([])
    setSelected(null)
    toast.success('Notification history cleared')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Real-time attendance updates, AI alerts, timetable notices, and institutional announcements."
        badge={`${unreadCount} Unread`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              onClick={() => navigate(`/${role}/notification-preferences`)}
              icon={<Sliders className="w-3.5 h-3.5" />}
            >
              Preferences
            </SecondaryButton>
            {unreadCount > 0 && (
              <PrimaryButton size="sm" onClick={handleMarkAll} icon={<CheckCheck className="w-3.5 h-3.5" />}>
                Mark All Read
              </PrimaryButton>
            )}
            <SecondaryButton size="sm" onClick={() => setClearConfirmOpen(true)} icon={<Trash2 className="w-3.5 h-3.5 text-rose-600" />}>
              Clear History
            </SecondaryButton>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <GlassCard className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs" hoverEffect={false}>
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notifications..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-[#172033]"
          />
        </div>

        <select value={category} onChange={(e) => setCategory(e.target.value)} className="py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold">
          <option value="ALL">All Categories</option>
          <option value="attendance_marked">Attendance Recorded</option>
          <option value="attendance_failed">Verification Failed</option>
          <option value="correction_requested">Correction Requests</option>
          <option value="correction_resolved">Correction Updates</option>
          <option value="low_attendance_warning">Low Attendance Warnings</option>
          <option value="shortage_prediction">AI Shortage Alerts</option>
          <option value="class_starting_soon">Class Starting Soon</option>
          <option value="timetable_changed">Timetable Changes</option>
          <option value="class_cancelled_rescheduled">Class Cancelled/Rescheduled</option>
          <option value="university_announcement">Announcements</option>
          <option value="system_security_alert">Security Alerts</option>
        </select>

        <select value={readFilter} onChange={(e) => setReadFilter(e.target.value as any)} className="py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold">
          <option value="ALL">Read &amp; Unread</option>
          <option value="false">Unread Only</option>
          <option value="true">Read Only</option>
        </select>

        <div className="flex items-center gap-2">
          <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="flex-1 py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold">
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`px-3 py-2 rounded-xl border font-semibold ${
              showArchived ? 'bg-violet-50 border-violet-300 text-[#7655E8]' : 'bg-white border-slate-200 text-[#64748B]'
            }`}
          >
            {showArchived ? 'Archived' : 'Inbox'}
          </button>
        </div>
      </GlassCard>

      {/* Split Inbox & Detail Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-6 p-4 space-y-2 max-h-[560px] overflow-y-auto">
          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No notifications match your current filters.
            </div>
          ) : (
            items.map((n) => {
              const nid = n._id || n.id
              const meta = getNotificationCategoryMeta(n.category)
              const CatIcon = meta.Icon
              const isSelected = (selected?._id || selected?.id) === nid
              return (
                <button
                  key={nid}
                  onClick={() => handleSelect(n)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                    isSelected
                      ? 'bg-emerald-50/60 border-emerald-300'
                      : !n.readAt
                      ? 'bg-white border-emerald-200/70'
                      : 'bg-white/70 border-slate-200/70 hover:bg-white'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${meta.bg} ${meta.text}`}>
                    <CatIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#172033] truncate">{n.title}</span>
                      {!n.readAt && <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[#64748B] line-clamp-2 mt-0.5">{n.message}</p>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
                      <span className={`px-2 py-0.5 rounded-full border font-semibold ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span>{formatRelativeTime(n.createdAt)}</span>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </GlassCard>

        {/* Detail Card */}
        <GlassCard className="lg:col-span-6 p-6 flex flex-col justify-between min-h-[340px]">
          {selected ? (
            (() => {
              const sid = selected._id || selected.id
              const meta = getNotificationCategoryMeta(selected.category)
              const CatIcon = meta.Icon
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${meta.bg} ${meta.text}`}>
                        <CatIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}`}>
                          {meta.label} • {selected.priority?.toUpperCase()}
                        </span>
                        <h3 className="text-base font-extrabold text-[#172033] mt-1">{selected.title}</h3>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-[#172033] leading-relaxed bg-slate-50/90 p-4 rounded-2xl border border-slate-200/70">
                    {selected.message}
                  </p>

                  <div className="text-xs text-[#64748B] space-y-1">
                    <div>Received: {new Date(selected.createdAt).toLocaleString()}</div>
                    <div>Status: {selected.readAt ? `Read (${new Date(selected.readAt).toLocaleString()})` : 'Unread'}</div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                    {selected.actionUrl && (
                      <PrimaryButton
                        size="sm"
                        onClick={() => navigate(selected.actionUrl)}
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Open Related View
                      </PrimaryButton>
                    )}
                    {!selected.archivedAt && (
                      <SecondaryButton size="sm" onClick={() => handleArchive(sid)} icon={<Archive className="w-3.5 h-3.5" />}>
                        Archive
                      </SecondaryButton>
                    )}
                    <SecondaryButton size="sm" onClick={() => handleDelete(sid)} icon={<Trash2 className="w-3.5 h-3.5 text-rose-600" />}>
                      Delete
                    </SecondaryButton>
                  </div>
                </div>
              )
            })()
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-[#64748B]">
              Select any notification to read full details or take action.
            </div>
          )}
        </GlassCard>
      </div>

      <ConfirmationDialog
        isOpen={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearAll}
        title="Clear Notification History"
        message="This permanently removes all notifications in your inbox and archive. Continue?"
        confirmText="Clear History"
        isDestructive
      />
    </div>
  )
}

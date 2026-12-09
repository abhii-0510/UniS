import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Send, CheckCircle2, XCircle, Bell, Users, Clock, Megaphone } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import {
  subjectsApi,
  facultyNotificationsApi,
  announcementsApi,
  correctionRequestsApi,
} from '../../services/api'
import { useNotifications } from './NotificationContext'
import { getNotificationCategoryMeta, formatRelativeTime } from './notificationMeta'

export function FacultyNotificationsPage() {
  const { notifications } = useNotifications()
  const [subjects, setSubjects] = useState<any[]>([])
  const [requests, setRequests] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Class Notification Composer
  const [targetType, setTargetType] = useState<'subject' | 'class'>('subject')
  const [selectedSubjectId, setSelectedSubjectId] = useState('')
  const [targetSection, setTargetSection] = useState('CS-3A')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal')
  const [category, setCategory] = useState<'academic_reminder' | 'class_starting_soon' | 'class_cancelled_rescheduled'>('academic_reminder')
  const [alsoPublishAnnouncement, setAlsoPublishAnnouncement] = useState(false)
  const [sending, setSending] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const [subRes, reqRes] = await Promise.all([
        subjectsApi.getMy(),
        correctionRequestsApi.list(),
      ])
      if (subRes.success) {
        setSubjects(subRes.data || [])
        if (subRes.data?.length > 0 && !selectedSubjectId) {
          setSelectedSubjectId(subRes.data[0]._id || subRes.data[0].id)
        }
      }
      if (reqRes.success) setRequests(reqRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load faculty communication console')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleSendToClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) {
      toast.error('Please enter both a notification title and message.')
      return
    }
    setSending(true)
    try {
      const res = await facultyNotificationsApi.sendToClass({
        title: title.trim(),
        message: message.trim(),
        targetType,
        targetIds: targetType === 'subject' && selectedSubjectId ? [selectedSubjectId] : [],
        targetSection: targetSection.trim() || undefined,
        priority,
        category,
      })

      if (alsoPublishAnnouncement) {
        await announcementsApi.create({
          title: title.trim(),
          content: `<p>${message.trim()}</p>`,
          targetType,
          targetIds: targetType === 'subject' && selectedSubjectId ? [selectedSubjectId] : [],
          targetSection: targetSection.trim() || undefined,
          priority,
        })
      }

      if (res.success) {
        toast.success(`Notified ${res.data.dispatchedCount} enrolled student(s)`)
        setTitle('')
        setMessage('')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send class notification')
    } finally {
      setSending(false)
    }
  }

  const handleResolveRequest = async (reqId: string, decision: 'approved' | 'rejected') => {
    try {
      const res = await correctionRequestsApi.resolve(reqId, {
        decision,
        resolutionNote: decision === 'approved' ? 'Verified and updated by faculty' : 'Declined after review',
      })
      if (res.success) {
        toast.success(`Correction request ${decision}; student notified automatically.`)
        loadData()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not resolve request')
    }
  }

  const facultyAlerts = notifications.slice(0, 8)
  const pendingReqs = requests.filter((r) => r.status === 'pending')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Communication & Class Alerts"
        subtitle="Notify students in your assigned subjects/sections, resolve attendance correction requests, and review shortage reminders."
        badge="Assigned Classes Scope"
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Send Notification to Enrolled Class Students */}
          <GlassCard className="lg:col-span-6 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" /> Notify Enrolled Class Students
            </h3>
            <form onSubmit={handleSendToClass} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#64748B] mb-1">Target Scope</label>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as any)}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                  >
                    <option value="subject">Assigned Subject Roster</option>
                    <option value="class">Assigned Class Section</option>
                  </select>
                </div>

                {targetType === 'subject' ? (
                  <div>
                    <label className="block font-semibold text-[#64748B] mb-1">Subject</label>
                    <select
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                    >
                      {subjects.map((s) => (
                        <option key={s._id || s.id} value={s._id || s.id}>
                          {s.code} – {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-[#64748B] mb-1">Section</label>
                    <input
                      type="text"
                      value={targetSection}
                      onChange={(e) => setTargetSection(e.target.value)}
                      placeholder="e.g. CS-3A"
                      className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#64748B] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                  >
                    <option value="academic_reminder">Academic Reminder</option>
                    <option value="class_starting_soon">Session Starting Soon</option>
                    <option value="class_cancelled_rescheduled">Class Rescheduled / Notice</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#64748B] mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Lab Preparation Reminder for Tomorrow"
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Message</label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write instructions or reminder for enrolled students..."
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoPublishAnnouncement}
                  onChange={(e) => setAlsoPublishAnnouncement(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <Megaphone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Also pin to student class Announcements feed</span>
              </label>

              <div className="pt-2 flex justify-end">
                <PrimaryButton type="submit" size="sm" isLoading={sending} icon={<Send className="w-3.5 h-3.5" />}>
                  Send Class Notification
                </PrimaryButton>
              </div>
            </form>
          </GlassCard>

          {/* Pending Correction Requests + Faculty Alerts */}
          <div className="lg:col-span-6 space-y-5">
            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" /> Pending Correction Requests ({pendingReqs.length})
                </h3>
              </div>

              {pendingReqs.length === 0 ? (
                <p className="text-xs text-[#64748B]">No pending student attendance correction requests.</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingReqs.map((r) => (
                    <div key={r.id} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#172033]">
                          {r.studentName} ({r.studentErpId}) → {r.requestedStatus.toUpperCase()}
                        </span>
                        <span className="font-mono text-[10px] text-amber-800">{r.sessionCode}</span>
                      </div>
                      <p className="text-[#64748B]">{r.reason}</p>
                      <div className="flex items-center gap-2">
                        <PrimaryButton size="sm" onClick={() => handleResolveRequest(r.id, 'approved')} icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                          Approve
                        </PrimaryButton>
                        <SecondaryButton size="sm" onClick={() => handleResolveRequest(r.id, 'rejected')} icon={<XCircle className="w-3.5 h-3.5 text-rose-600" />}>
                          Reject
                        </SecondaryButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#7655E8]" /> Recent Faculty Alerts
              </h3>
              {facultyAlerts.length === 0 ? (
                <p className="text-xs text-[#64748B]">No recent faculty alerts.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {facultyAlerts.map((n) => {
                    const meta = getNotificationCategoryMeta(n.category)
                    return (
                      <div key={n._id || n.id} className="py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#172033] flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${meta.badge}`}>
                              {meta.label}
                            </span>
                            {n.title}
                          </span>
                          <span className="text-[10px] text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5">{n.message}</p>
                      </div>
                    )
                  })}
                </div>
              )}
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import {
  Send,
  CalendarClock,
  BarChart3,
  Eye,
  Sparkles,
  Bold,
  Italic,
  List,
  Link as LinkIcon,
  Trash2,
  Play,
  Megaphone,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { ConfirmationDialog } from '../../shared/ui/ConfirmationDialog'
import {
  adminNotificationsApi,
  announcementsApi,
  departmentsApi,
  programsApi,
  semestersApi,
  subjectsApi,
} from '../../services/api'

export function AdminNotificationsPage() {
  const [tab, setTab] = useState<'composer' | 'scheduled' | 'analytics'>('composer')

  // Composer State
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [mode, setMode] = useState<'notification' | 'announcement'>('announcement')
  const [targetType, setTargetType] = useState<'university' | 'department' | 'program' | 'semester' | 'class' | 'subject' | 'role'>('university')
  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [targetSection, setTargetSection] = useState('CS-3A')
  const [category, setCategory] = useState('university_announcement')
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal')
  const [pinned, setPinned] = useState(false)
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  const [scheduledFor, setScheduledFor] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [attachmentName, setAttachmentName] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [confirmBroadcastOpen, setConfirmBroadcastOpen] = useState(false)
  const [sending, setSending] = useState(false)

  // Metadata
  const [depts, setDepts] = useState<any[]>([])
  const [progs, setProgs] = useState<any[]>([])
  const [sems, setSems] = useState<any[]>([])
  const [subs, setSubs] = useState<any[]>([])

  // Scheduled & Analytics & Smart Suggestions
  const [scheduledBatches, setScheduledBatches] = useState<any[]>([])
  const [scheduledAnns, setScheduledAnns] = useState<any[]>([])
  const [analytics, setAnalytics] = useState<any>(null)
  const [smartSuggestions, setSmartSuggestions] = useState<any>(null)
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly'>('daily')
  const [editingJobId, setEditingJobId] = useState<string | null>(null)
  const [editJobTitle, setEditJobTitle] = useState('')
  const [editJobSchedule, setEditJobSchedule] = useState('')

  const loadMeta = async () => {
    try {
      const [dRes, pRes, sRes, subRes] = await Promise.all([
        departmentsApi.list({}),
        programsApi.list({}),
        semestersApi.list({}),
        subjectsApi.list({}),
      ])
      if (dRes.success) setDepts(dRes.data || [])
      if (pRes.success) setProgs(pRes.data || [])
      if (sRes.success) setSems(sRes.data || [])
      if (subRes.success) setSubs(subRes.data || [])
    } catch (_e) {}
  }

  const loadScheduledAndAnalytics = async () => {
    try {
      const [schedRes, annRes, anaRes, sugRes] = await Promise.all([
        adminNotificationsApi.listScheduled(),
        announcementsApi.list({ status: 'scheduled' }),
        adminNotificationsApi.getAnalytics(),
        adminNotificationsApi.getSmartSuggestions(),
      ])
      if (schedRes.success) setScheduledBatches(schedRes.data || [])
      if (annRes.success) setScheduledAnns(annRes.data || [])
      if (anaRes.success) setAnalytics(anaRes.data)
      if (sugRes.success) setSmartSuggestions(sugRes.data)
    } catch (_e) {}
  }

  useEffect(() => {
    loadMeta()
    loadScheduledAndAnalytics()
  }, [])

  const applyFormatSnippet = (snippet: string) => {
    setContent((prev) => (prev ? `${prev}\n${snippet}` : snippet))
  }

  const executePublish = async (confirmedUni = false) => {
    if (!title.trim() || !content.trim()) {
      toast.error('Title and message content are required.')
      return
    }
    if (targetType === 'university' && !confirmedUni && !scheduleEnabled) {
      setConfirmBroadcastOpen(true)
      return
    }

    setSending(true)
    try {
      const targetIds =
        targetType === 'university'
          ? []
          : selectedTargetId
          ? [selectedTargetId]
          : []

      const attachments =
        attachmentName.trim() && attachmentUrl.trim()
          ? [{ name: attachmentName.trim(), url: attachmentUrl.trim() }]
          : []

      if (scheduleEnabled) {
        if (!scheduledFor) {
          toast.error('Choose a valid schedule date and time.')
          setSending(false)
          return
        }
        if (mode === 'announcement') {
          await announcementsApi.create({
            title: title.trim(),
            content,
            targetType,
            targetIds,
            targetSection: targetType === 'class' ? targetSection : undefined,
            priority,
            category,
            pinned,
            attachments,
            publishAt: new Date(scheduledFor).toISOString(),
            expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
            status: 'scheduled',
          })
        } else {
          await adminNotificationsApi.schedule({
            title: title.trim(),
            message: content.replace(/<[^>]+>/g, ''),
            category,
            priority,
            targetType,
            targetIds,
            targetSection: targetType === 'class' ? targetSection : undefined,
            scheduledFor: new Date(scheduledFor).toISOString(),
          })
        }
        toast.success('Notification scheduled for automated dispatch')
      } else {
        if (mode === 'announcement') {
          await announcementsApi.create({
            title: title.trim(),
            content,
            targetType,
            targetIds,
            targetSection: targetType === 'class' ? targetSection : undefined,
            priority,
            category,
            pinned,
            attachments,
            expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
            status: 'published',
            confirmUniversityWide: true,
          })
          toast.success('Announcement published & real-time notifications delivered')
        } else {
          const res = await adminNotificationsApi.send({
            title: title.trim(),
            message: content.replace(/<[^>]+>/g, ''),
            category,
            priority,
            targetType,
            targetIds,
            targetSection: targetType === 'class' ? targetSection : undefined,
            confirmUniversityWide: true,
          })
          toast.success(`Dispatched to ${res.data.dispatchedCount} recipient(s)`)
        }
      }

      setTitle('')
      setContent('')
      setAttachmentName('')
      setAttachmentUrl('')
      setConfirmBroadcastOpen(false)
      loadScheduledAndAnalytics()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to publish communication')
    } finally {
      setSending(false)
    }
  }

  const handleCancelBatch = async (id: string) => {
    try {
      await adminNotificationsApi.cancelScheduled(id)
      toast.success('Scheduled notification cancelled')
      loadScheduledAndAnalytics()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not cancel scheduled notification')
    }
  }

  const handleSaveScheduledEdit = async (id: string) => {
    try {
      await adminNotificationsApi.updateScheduled(id, {
        title: editJobTitle.trim() || undefined,
        scheduledFor: editJobSchedule ? new Date(editJobSchedule).toISOString() : undefined,
      })
      toast.success('Scheduled notification updated')
      setEditingJobId(null)
      loadScheduledAndAnalytics()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update scheduled item')
    }
  }

  const handleRunSmartReminders = async () => {
    try {
      const res = await adminNotificationsApi.runSmartReminders()
      if (res.success) {
        toast.success(
          `AI Reminder Sweep complete: ${res.data.notificationsCreated} new reminders sent (${res.data.skippedDuplicates} duplicates prevented)`
        )
        loadScheduledAndAnalytics()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Smart reminder execution failed')
    }
  }

  const handleProcessScheduled = async () => {
    try {
      const res = await adminNotificationsApi.processScheduled()
      toast.success(`Processed ${res.data?.processedJobs ?? 0} due scheduled job(s)`)
      loadScheduledAndAnalytics()
    } catch (_e) {}
  }

  const targetChoices =
    targetType === 'department'
      ? depts.map((d) => ({ id: d._id || d.id, label: `${d.code} – ${d.name}` }))
      : targetType === 'program'
      ? progs.map((p) => ({ id: p._id || p.id, label: `${p.code} – ${p.name}` }))
      : targetType === 'semester'
      ? sems.map((s) => ({ id: s._id || s.id, label: s.name }))
      : targetType === 'subject'
      ? subs.map((s) => ({ id: s._id || s.id, label: `${s.code} – ${s.name}` }))
      : targetType === 'role'
      ? [
          { id: 'student', label: 'All Students' },
          { id: 'faculty', label: 'All Faculty' },
        ]
      : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Notification & Communication Hub"
        subtitle="Compose targeted announcements, manage scheduled dispatches, trigger AI reminders, and monitor multi-channel delivery analytics."
        badge="Communication Governance"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton size="sm" onClick={handleRunSmartReminders} icon={<Sparkles className="w-3.5 h-3.5 text-[#7655E8]" />}>
              Trigger AI Smart Reminders
            </SecondaryButton>
            <div className="inline-flex rounded-full bg-white border border-slate-200 p-1 text-xs font-semibold">
              {[
                { id: 'composer', label: 'Composer', Icon: Send },
                { id: 'scheduled', label: 'Scheduled', Icon: CalendarClock },
                { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as any)}
                  className={`px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${
                    tab === t.id ? 'bg-emerald-600 text-white shadow-xs' : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <t.Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {tab === 'composer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard className="lg:col-span-8 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-emerald-600" /> Notification &amp; Announcement Composer
              </h3>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as any)}
                className="py-1.5 px-3 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#172033]"
              >
                <option value="announcement">Rich Announcement + Alert</option>
                <option value="notification">Direct Alert Only</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Target Audience</label>
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as any)
                    setSelectedTargetId('')
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                >
                  <option value="university">University-Wide</option>
                  <option value="department">Specific Department</option>
                  <option value="program">Specific Program</option>
                  <option value="semester">Specific Semester</option>
                  <option value="class">Specific Class Section</option>
                  <option value="subject">Specific Subject</option>
                  <option value="role">Students or Faculty Role</option>
                </select>
              </div>

              {targetChoices.length > 0 && (
                <div>
                  <label className="block font-semibold text-[#64748B] mb-1">Target Entity</label>
                  <select
                    value={selectedTargetId}
                    onChange={(e) => setSelectedTargetId(e.target.value)}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                  >
                    <option value="">Select target...</option>
                    {targetChoices.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {targetType === 'class' && (
                <div>
                  <label className="block font-semibold text-[#64748B] mb-1">Class Section</label>
                  <input
                    type="text"
                    value={targetSection}
                    onChange={(e) => setTargetSection(e.target.value)}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter clear announcement headline..."
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200"
                >
                  <option value="university_announcement">University Announcement</option>
                  <option value="examination_notice">Examination Notification</option>
                  <option value="admin_update">Administrative Update</option>
                  <option value="academic_reminder">Academic Reminder</option>
                  <option value="system_security_alert">System Security Alert</option>
                </select>
              </div>
            </div>

            {/* Clean Rich Formatting Toolbar */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#64748B]">Formatted Message</label>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => applyFormatSnippet('<b>Important:</b> ')} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200" title="Bold"><Bold className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => applyFormatSnippet('<i>Note:</i> ')} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200" title="Italic"><Italic className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => applyFormatSnippet('<ul><li>Action item</li></ul>')} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200" title="Bullet List"><List className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => applyFormatSnippet('<a href="https://university.edu">View Circular Portal</a>')} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200" title="Insert Link"><LinkIcon className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write content (supports safe formatting tags <b>, <i>, <ul>, <a>)..."
                className="w-full py-2.5 px-3 rounded-xl bg-white border border-slate-200 font-sans"
              />
            </div>

            {/* Attachment Link & Scheduling */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
              <input
                type="text"
                placeholder="Optional attachment label (e.g. Exam Schedule PDF)"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="py-2 px-3 rounded-xl bg-white border border-slate-200"
              />
              <input
                type="text"
                placeholder="Optional attachment URL (https://... or /docs/...)"
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                className="py-2 px-3 rounded-xl bg-white border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#172033]">
                <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                Pin Announcement
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#172033]">
                <input type="checkbox" checked={scheduleEnabled} onChange={(e) => setScheduleEnabled(e.target.checked)} className="w-4 h-4 accent-violet-600" />
                Schedule Future Publish
              </label>

              <div>
                <label className="block text-[10px] text-[#64748B]">Expiry Date (Optional)</label>
                <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="w-full py-1.5 px-2.5 rounded-xl bg-white border border-slate-200" />
              </div>
            </div>

            {scheduleEnabled && (
              <div className="text-xs">
                <label className="block font-semibold text-[#64748B] mb-1">Publish / Send Timestamp</label>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="py-2 px-3 rounded-xl bg-white border border-slate-200"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <SecondaryButton size="sm" onClick={() => setPreviewOpen(!previewOpen)} icon={<Eye className="w-3.5 h-3.5" />}>
                {previewOpen ? 'Hide Preview' : 'Preview'}
              </SecondaryButton>
              <PrimaryButton size="sm" isLoading={sending} onClick={() => executePublish(false)} icon={<Send className="w-3.5 h-3.5" />}>
                {scheduleEnabled ? 'Schedule Notification' : 'Publish & Dispatch'}
              </PrimaryButton>
            </div>
          </GlassCard>

          {/* Live Preview & AI Timing Suggestions Pane */}
          <div className="lg:col-span-4 space-y-4">
            <GlassCard className="p-5 space-y-3 h-fit">
              <div className="text-xs font-bold text-[#7655E8] flex items-center gap-1.5">
                <Eye className="w-4 h-4" /> Recipient Preview
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#64748B]">
                  <span>{targetType}</span>
                  <span className="text-emerald-700">{priority}</span>
                </div>
                <div className="text-sm font-extrabold text-[#172033]">
                  {title || 'Announcement Headline Preview'}
                </div>
                <div
                  className="text-xs text-[#64748B] leading-relaxed"
                  dangerouslySetInnerHTML={{
                    __html: content || '<p>Formatted message body appears here prior to publishing.</p>',
                  }}
                />
              </div>
            </GlassCard>

            {smartSuggestions && (
              <GlassCard className="p-5 space-y-3 border-violet-200/80">
                <div className="text-xs font-bold text-[#7655E8] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> AI Suggested Timing &amp; Drafts
                </div>
                <div className="text-[11px] text-[#64748B] bg-violet-50/70 p-2.5 rounded-xl border border-violet-200/60">
                  <strong>Recommended Window:</strong> {smartSuggestions.suggestedTimingNote}
                </div>
                <div className="space-y-2">
                  {(smartSuggestions.suggestions || []).map((sug: any) => (
                    <div key={sug.id} className="p-3 rounded-xl bg-white border border-slate-200/80 text-xs space-y-1.5">
                      <div className="font-bold text-[#172033]">{sug.title}</div>
                      <p className="text-[11px] text-[#64748B]">{sug.reason}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTitle(sug.title)
                          setContent(`<p>${sug.message}</p>`)
                          setTargetType(sug.targetType)
                          setSelectedTargetId(sug.targetIds?.[0] || '')
                          setPriority(sug.priority)
                          toast.success('Loaded verified draft into composer')
                        }}
                        className="text-[11px] font-bold text-[#7655E8] hover:underline"
                      >
                        Load Draft into Composer →
                      </button>
                    </div>
                  ))}
                </div>
              </GlassCard>
            )}
          </div>
        </div>
      )}

      {tab === 'scheduled' && (
        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#172033]">Scheduled Notification &amp; Announcement Queue</h3>
            <SecondaryButton size="sm" onClick={handleProcessScheduled} icon={<Play className="w-3.5 h-3.5" />}>
              Run Due Jobs Now
            </SecondaryButton>
          </div>

          <div className="space-y-2.5 text-xs">
            {scheduledBatches.length === 0 && scheduledAnns.length === 0 ? (
              <p className="text-[#64748B]">No scheduled notifications queued.</p>
            ) : (
              <>
                {scheduledBatches.map((j) => (
                  <div key={j.id} className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-[#172033]">{j.title}</div>
                        <div className="text-[11px] text-[#64748B]">
                          Scheduled: {new Date(j.scheduledFor).toLocaleString()} • Target: {j.targetType} • Status: <strong>{j.status}</strong>
                        </div>
                      </div>
                      {j.status === 'scheduled' && (
                        <div className="flex items-center gap-2">
                          <SecondaryButton
                            size="sm"
                            onClick={() => {
                              setEditingJobId(j.id)
                              setEditJobTitle(j.title)
                              setEditJobSchedule(new Date(j.scheduledFor).toISOString().slice(0, 16))
                            }}
                          >
                            Edit
                          </SecondaryButton>
                          <SecondaryButton size="sm" onClick={() => handleCancelBatch(j.id)} icon={<Trash2 className="w-3.5 h-3.5 text-rose-600" />}>
                            Cancel
                          </SecondaryButton>
                        </div>
                      )}
                    </div>

                    {editingJobId === j.id && (
                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                        <input
                          type="text"
                          value={editJobTitle}
                          onChange={(e) => setEditJobTitle(e.target.value)}
                          className="py-1.5 px-2.5 rounded-xl bg-slate-50 border border-slate-200"
                        />
                        <input
                          type="datetime-local"
                          value={editJobSchedule}
                          onChange={(e) => setEditJobSchedule(e.target.value)}
                          className="py-1.5 px-2.5 rounded-xl bg-slate-50 border border-slate-200"
                        />
                        <div className="flex gap-2">
                          <PrimaryButton size="sm" onClick={() => handleSaveScheduledEdit(j.id)}>Save</PrimaryButton>
                          <SecondaryButton size="sm" onClick={() => setEditingJobId(null)}>Close</SecondaryButton>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {scheduledAnns.map((a) => (
                  <div key={a._id || a.id} className="p-3.5 rounded-2xl bg-violet-50/40 border border-violet-200 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#172033]">[Announcement] {a.title}</div>
                      <div className="text-[11px] text-[#64748B]">
                        Publish At: {new Date(a.publishAt).toLocaleString()} • Target: {a.targetType}
                      </div>
                    </div>
                    <SecondaryButton
                      size="sm"
                      onClick={async () => {
                        await announcementsApi.update(a._id || a.id, { status: 'cancelled' })
                        toast.success('Scheduled announcement cancelled')
                        loadScheduledAndAnalytics()
                      }}
                    >
                      Cancel
                    </SecondaryButton>
                  </div>
                ))}
              </>
            )}
          </div>
        </GlassCard>
      )}

      {tab === 'analytics' && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard title="Notifications Sent" value={analytics.kpis.totalNotificationsSent} icon={Send} color="blue" />
            <StatCard title="Delivery Success Rate" value={`${analytics.kpis.successfulDeliveryRate}%`} icon={CheckCircle2} color="emerald" />
            <StatCard title="Failed Deliveries" value={analytics.kpis.failedDeliveryCount} icon={AlertTriangle} color="rose" />
            <StatCard title="Read Engagement Rate" value={`${analytics.kpis.readRate}%`} icon={Eye} color="violet" subtitle={`${analytics.kpis.unreadCount} unread`} />
            <StatCard title="Active Announcements" value={analytics.kpis.publishedAnnouncements} icon={Megaphone} color="amber" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">
                  {trendMode === 'daily' ? 'Daily' : 'Weekly'} Notification Volume vs Read Rate
                </h3>
                <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
                  <button
                    onClick={() => setTrendMode('daily')}
                    className={`px-2.5 py-0.5 rounded-full ${trendMode === 'daily' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-[#64748B]'}`}
                  >
                    Daily
                  </button>
                  <button
                    onClick={() => setTrendMode('weekly')}
                    className={`px-2.5 py-0.5 rounded-full ${trendMode === 'weekly' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-[#64748B]'}`}
                  >
                    Weekly
                  </button>
                </div>
              </div>
              {(trendMode === 'daily' ? analytics.dailyTrends : analytics.weeklyTrends)?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendMode === 'daily' ? analytics.dailyTrends : analytics.weeklyTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey={trendMode === 'daily' ? 'date' : 'week'} tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="sent" name="Sent" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.15} />
                      <Area type="monotone" dataKey="read" name="Read" stroke="#10B981" fill="#10B981" fillOpacity={0.2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No delivery history yet.</div>
              )}
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172033]">Most Active Categories</h3>
              {analytics.categoryBreakdown?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.categoryBreakdown.slice(0, 6)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="category" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Messages" fill="#7655E8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No categories recorded.</div>
              )}
            </GlassCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <GlassCard className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172033]">Department-Wise Engagement</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(analytics.departmentEngagement || []).map((d: any) => (
                  <div key={d.department} className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-[#172033]">{d.department}</span>
                    <span className="text-[#64748B]">{d.read}/{d.sent} read (<strong>{d.readRate}%</strong>)</span>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172033]">Announcement Read Acknowledgements</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(analytics.announcementEngagement || []).map((a: any) => (
                  <div key={a.announcementId} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033] truncate">{a.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">{a.acknowledgements} read</span>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>

          {/* Multi-Channel Delivery Audit Table */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#172033]">Recent Channel Delivery Logs</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[#64748B] font-semibold">
                  <tr>
                    <th className="px-3 py-2">Channel</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Attempts</th>
                    <th className="px-3 py-2">Reference / Error</th>
                    <th className="px-3 py-2">Last Attempt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analytics.recentDeliveries || []).map((d: any) => (
                    <tr key={d._id || d.id}>
                      <td className="px-3 py-2 font-mono uppercase">{d.channel}</td>
                      <td className="px-3 py-2 font-bold">{d.status}</td>
                      <td className="px-3 py-2">{d.attempts}</td>
                      <td className="px-3 py-2 text-[#64748B]">{d.errorMessage || d.providerReference || '-'}</td>
                      <td className="px-3 py-2 text-[11px]">{new Date(d.lastAttemptAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}

      <ConfirmationDialog
        isOpen={confirmBroadcastOpen}
        onClose={() => setConfirmBroadcastOpen(false)}
        onConfirm={() => executePublish(true)}
        title="Confirm University-Wide Broadcast"
        message={`Send "${title}" immediately to all active students, faculty, and staff?`}
        confirmText="Publish University-Wide"
      />
    </div>
  )
}

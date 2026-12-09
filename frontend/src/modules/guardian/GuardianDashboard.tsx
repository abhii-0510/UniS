import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import {
  ShieldCheck,
  AlertTriangle,
  Calendar,
  Megaphone,
  UserPlus,
  CheckCircle2,
  Bell,
  Lock,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { guardianApi } from '../../services/api'
import { NotificationPreferencesForm } from '../notifications/NotificationPreferencesPage'

export function GuardianDashboard() {
  const [overview, setOverview] = useState<any>(null)
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [attendance, setAttendance] = useState<any>(null)
  const [timetable, setTimetable] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [activeSection, setActiveSection] = useState<'overview' | 'timetable' | 'announcements' | 'preferences'>('overview')
  const [isLoading, setIsLoading] = useState(true)
  const [portalDisabledMsg, setPortalDisabledMsg] = useState<string | null>(null)

  // Strict exact-match link request form (zero student directory search!)
  const [studentErpId, setStudentErpId] = useState('')
  const [studentEmail, setStudentEmail] = useState('')
  const [relationship, setRelationship] = useState('Parent / Guardian')
  const [requestingLink, setRequestingLink] = useState(false)

  const loadLinkedOverview = useCallback(async () => {
    setIsLoading(true)
    setPortalDisabledMsg(null)
    try {
      const [stuRes, annRes] = await Promise.all([
        guardianApi.listStudents(),
        guardianApi.getAnnouncements().catch(() => ({ success: false, data: [] })),
      ])
      if (stuRes.success) {
        setOverview(stuRes.data)
        const firstActive = (stuRes.data?.links || []).find((l: any) => l.isAuthorized)
        if (firstActive) setSelectedStudentId(firstActive.studentId)
      }
      if (annRes.success) setAnnouncements(annRes.data || [])
    } catch (err: any) {
      if (err.response?.status === 403) {
        setPortalDisabledMsg(err.response?.data?.message || 'Guardian access is disabled or unverified.')
      } else {
        toast.error(err.response?.data?.message || 'Failed to load Guardian Portal')
      }
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadLinkedOverview()
  }, [loadLinkedOverview])

  useEffect(() => {
    if (!selectedStudentId) {
      setAttendance(null)
      setTimetable([])
      return
    }
    async function loadWardDetails() {
      try {
        const [attRes, ttRes] = await Promise.all([
          guardianApi.getStudentAttendance(selectedStudentId),
          guardianApi.getStudentTimetable(selectedStudentId),
        ])
        if (attRes.success) setAttendance(attRes.data)
        if (ttRes.success) setTimetable(ttRes.data || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Restricted ward details')
      }
    }
    loadWardDetails()
  }, [selectedStudentId])

  const handleLinkRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!studentErpId.trim() || !studentEmail.trim()) {
      toast.error('Enter exact student ERP ID and registered university email')
      return
    }
    setRequestingLink(true)
    try {
      const res = await guardianApi.requestLink({
        studentErpId: studentErpId.trim(),
        studentEmail: studentEmail.trim(),
        relationship,
      })
      if (res.success) {
        toast.success('Verification request sent to student for consent and admin authorization')
        setStudentErpId('')
        setStudentEmail('')
        await loadLinkedOverview()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Link request rejected')
    } finally {
      setRequestingLink(false)
    }
  }

  if (isLoading) return <LoadingSkeleton rows={6} />

  if (portalDisabledMsg) {
    return (
      <GlassCard className="p-8 max-w-xl mx-auto text-center space-y-3 border-amber-200 bg-amber-50/70">
        <Lock className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="text-lg font-bold text-[#172033]">Guardian Portal Restricted</h2>
        <p className="text-xs text-[#64748B]">{portalDisabledMsg}</p>
      </GlassCard>
    )
  }

  const profile = overview?.guardianProfile
  const links = overview?.links || []
  const authorizedLinks = links.filter((l: any) => l.isAuthorized)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parent / Guardian Attendance Portal"
        subtitle="Consent-based, university-authorized academic attendance and timetable visibility for linked students."
        badge={profile?.verificationStatus === 'verified' ? 'Verified Guardian' : 'Pending Verification'}
      />

      {/* Guardian Portal Navigation */}
      <div className="flex flex-wrap gap-2 bg-white/75 p-1.5 rounded-2xl border border-slate-200/80">
        {[
          { key: 'overview', label: 'Attendance & Alerts', icon: ShieldCheck },
          { key: 'timetable', label: 'Class Timetable', icon: Calendar },
          { key: 'announcements', label: 'Announcements', icon: Megaphone },
          { key: 'preferences', label: 'Notification Preferences', icon: Bell },
        ].map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.key}
              onClick={() => setActiveSection(tab.key as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold ${
                activeSection === tab.key
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-[#64748B] hover:bg-white hover:text-[#172033]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Linked Student Switcher + Pending Links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <GlassCard className="p-5 lg:col-span-2 space-y-3">
          <h3 className="text-sm font-bold text-[#172033]">Linked Students</h3>
          {links.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              No linked students yet. Submit an exact Student ERP ID &amp; Email verification request on the right.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {links.map((l: any) => (
                <button
                  key={l.linkId}
                  disabled={!l.isAuthorized}
                  onClick={() => setSelectedStudentId(l.studentId)}
                  className={`p-3 rounded-2xl border text-left transition-all min-w-[210px] ${
                    selectedStudentId === l.studentId
                      ? 'border-emerald-500 bg-emerald-50/70 shadow-xs'
                      : l.isAuthorized
                      ? 'border-slate-200 bg-white hover:border-emerald-300'
                      : 'border-amber-200 bg-amber-50/50 opacity-80 cursor-not-allowed'
                  }`}
                >
                  <p className="text-xs font-bold text-[#172033]">{l.student?.name}</p>
                  <p className="text-[11px] font-mono text-[#64748B]">{l.student?.erpId}</p>
                  <p className="text-[10px] mt-1 font-semibold uppercase text-emerald-700">
                    {l.isAuthorized
                      ? 'Active Authorized Access'
                      : `Status: ${l.status} (Consent: ${l.studentConsent})`}
                  </p>
                </button>
              ))}
            </div>
          )}
        </GlassCard>

        {/* Exact Match Link Request (No Directory Search) */}
        <GlassCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172033] flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-emerald-600" /> Link Another Student
          </h3>
          <p className="text-[11px] text-[#64748B]">
            Privacy protection: Open student search is disabled. Both exact ERP ID and university email are required.
          </p>
          <form onSubmit={handleLinkRequest} className="space-y-2.5">
            <input
              type="text"
              placeholder="Exact Student ERP ID"
              value={studentErpId}
              onChange={(e) => setStudentErpId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              type="email"
              placeholder="Exact Student Email"
              value={studentEmail}
              onChange={(e) => setStudentEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              type="text"
              placeholder="Relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <PrimaryButton type="submit" size="sm" isLoading={requestingLink} className="w-full">
              Request Verification Link
            </PrimaryButton>
          </form>
        </GlassCard>
      </div>

      {/* Active Section Content */}
      {activeSection === 'overview' && (
        <>
          {authorizedLinks.length === 0 ? (
            <GlassCard className="p-8 text-center text-xs text-[#64748B]">
              Student consent and administrator verification are required before attendance analytics become visible.
            </GlassCard>
          ) : attendance ? (
            <div className="space-y-6">
              {/* Student Attendance Header */}
              <div className="rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#047857] p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-emerald-100 font-bold">Authorized Ward Overview</p>
                  <h2 className="text-2xl font-extrabold mt-0.5">{attendance.student?.name}</h2>
                  <p className="text-xs text-white/85">
                    {attendance.student?.erpId} • {attendance.student?.program} • Sem {attendance.student?.semester} ({attendance.student?.section})
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-4xl font-extrabold">
                    {attendance.summary?.overallPercentage !== null ? `${attendance.summary.overallPercentage}%` : 'No Data'}
                  </div>
                  <p className="text-xs text-emerald-100">
                    {attendance.summary?.attendedClasses || 0} / {attendance.summary?.conductedClasses || 0} classes • {attendance.summary?.eligibilityStatus}
                  </p>
                </div>
              </div>

              {/* Shortage Warnings */}
              {(attendance.shortageAlerts || []).length > 0 && (
                <div className="space-y-2">
                  {attendance.shortageAlerts.map((w: any) => (
                    <div key={w.subjectCode} className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-xs text-rose-800">
                      <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Subject-wise Breakdown */}
              <GlassCard className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172033]">Subject-Wise Attendance</h3>
                <div className="space-y-3">
                  {(attendance.subjects || []).map((sub: any) => (
                    <div key={sub.subjectId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-[#172033]">{sub.code} — {sub.name}</span>
                        <span className="text-[#64748B]">
                          {sub.attended}/{sub.conducted} classes ({sub.percentage !== null ? `${sub.percentage}%` : 'No Data'})
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            (sub.percentage ?? 100) >= (attendance.summary?.requiredThreshold || 75)
                              ? 'bg-emerald-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${sub.percentage ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#64748B] pt-2 border-t border-slate-100">
                  {attendance.academicExaminationNotice}
                </p>
              </GlassCard>
            </div>
          ) : (
            <LoadingSkeleton rows={4} />
          )}
        </>
      )}

      {activeSection === 'timetable' && (
        <GlassCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172033]">Linked Student Weekly Class Timetable</h3>
          {timetable.length === 0 ? (
            <p className="text-xs text-[#64748B]">No active timetable slots found for the selected student.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {timetable.map((slot: any) => (
                <div key={slot._id || slot.id} className="p-3.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#172033]">
                      {slot.weekday} • {slot.startTime} - {slot.endTime}
                    </p>
                    <p className="text-[#64748B]">
                      {slot.subject?.code} {slot.subject?.name} • Room {slot.classroom?.roomNumber || slot.classroom?.name}
                    </p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {activeSection === 'announcements' && (
        <GlassCard className="p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172033]">University &amp; Class Announcements</h3>
          {announcements.length === 0 ? (
            <p className="text-xs text-[#64748B]">No active announcements for your linked student scope.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a: any) => (
                <div key={a.id || a._id} className="p-4 rounded-2xl border border-slate-200 bg-white space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#172033]">{a.title}</h4>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {a.targetType}
                    </span>
                  </div>
                  <div
                    className="text-xs text-[#475569]"
                    dangerouslySetInnerHTML={{ __html: a.content }}
                  />
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {activeSection === 'preferences' && <NotificationPreferencesForm embedded />}
    </div>
  )
}

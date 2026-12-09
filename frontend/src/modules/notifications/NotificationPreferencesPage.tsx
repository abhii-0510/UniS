import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Bell, Mail, Smartphone, MessageSquare, Clock, ShieldCheck, Save } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { notificationPreferencesApi } from '../../services/api'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function NotificationPreferencesForm({ embedded = false }: { embedded?: boolean }) {
  const [prefs, setPrefs] = useState<any>(null)
  const [providerStatus, setProviderStatus] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadPrefs = async () => {
    setLoading(true)
    try {
      const res = await notificationPreferencesApi.get()
      if (res.success) {
        setPrefs(res.data)
        setProviderStatus(res.providerStatus)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load preferences')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPrefs()
  }, [])

  const handleSave = async () => {
    if (!prefs) return
    setSaving(true)
    try {
      const res = await notificationPreferencesApi.update({
        categoryPreferences: prefs.categoryPreferences,
        channelPreferences: prefs.channelPreferences,
        quietHours: prefs.quietHours,
        digestFrequency: prefs.digestFrequency,
      })
      if (res.success) {
        setPrefs(res.data)
        toast.success('Notification preferences saved')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not save preferences')
    } finally {
      setSaving(false)
    }
  }

  const handleEnableBrowserPush = async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      toast.error('Browser push notifications are not supported in this browser.')
      return
    }
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') {
        toast.error('Browser notification permission was denied.')
        return
      }
      const reg = await navigator.serviceWorker.register('/sw.js')
      if (!providerStatus?.vapidPublicKey) {
        toast.error('Server VAPID push key is not configured in environment variables.')
        return
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(providerStatus.vapidPublicKey) as unknown as BufferSource,
      })
      await notificationPreferencesApi.subscribePush(sub.toJSON())
      toast.success('Browser push subscription activated')
      loadPrefs()
    } catch (err: any) {
      toast.error(err?.message || 'Push subscription failed')
    }
  }

  if (loading || !prefs) return <LoadingSkeleton rows={4} />

  return (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title="Notification Preferences & Channels"
          subtitle="Manage alert categories, multi-channel subscriptions, quiet hours, and summary cadence."
          badge="Preference Controls"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Category Preferences */}
        <GlassCard className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-600" /> Alert Categories
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {[
              { key: 'attendance', title: 'Attendance Notifications', desc: 'Recorded check-ins, failures, and correction outcomes' },
              { key: 'academic', title: 'Academic &amp; Exam Reminders', desc: 'Deadlines, exam notices, and course updates' },
              { key: 'timetable', title: 'Timetable &amp; Schedule Alerts', desc: 'Rescheduled, cancelled, or upcoming sessions' },
              { key: 'announcements', title: 'University Announcements', desc: 'Campus-wide, department, and class circulars' },
              { key: 'aiReminders', title: 'AI Smart Reminders', desc: 'Proactive shortage risk and streak reminders' },
            ].map((item) => (
              <label key={item.key} className="py-3 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-bold text-[#172033]" dangerouslySetInnerHTML={{ __html: item.title }} />
                  <div className="text-[11px] text-[#64748B]">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.categoryPreferences[item.key]}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      categoryPreferences: { ...prefs.categoryPreferences, [item.key]: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
            ))}

            <div className="py-3 flex items-center justify-between gap-3 opacity-85">
              <div>
                <div className="font-bold text-[#172033] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-600" /> System Security &amp; Mandatory Policy Alerts
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Required by institutional policy; cannot be disabled.
                </div>
              </div>
              <input type="checkbox" checked disabled className="w-4 h-4" />
            </div>
          </div>
        </GlassCard>

        {/* Channels, Quiet Hours, Frequency */}
        <GlassCard className="p-5 space-y-5">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#7655E8]" /> Delivery Channels
            </h3>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <div>
                  <span className="font-bold text-[#172033]">In-App Real-Time Alerts (Socket.IO)</span>
                  <div className="text-[10px] text-emerald-700 font-semibold">Active &amp; primary channel</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.channelPreferences.inApp}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      channelPreferences: { ...prefs.channelPreferences, inApp: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <div>
                  <span className="font-bold text-[#172033] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-blue-600" /> Email Notifications
                  </span>
                  <div className="text-[10px] text-[#64748B]">
                    Provider status: {providerStatus?.emailConfigured ? 'SMTP Configured' : 'SMTP credentials not set (deliveries logged accurately as failed)'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.channelPreferences.email}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      channelPreferences: { ...prefs.channelPreferences, email: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <div>
                  <span className="font-bold text-[#172033]">Browser Push Notifications (Service Worker)</span>
                  <div className="text-[10px] text-[#64748B]">
                    {providerStatus?.pushConfigured ? `VAPID Ready • ${prefs.pushSubscriptionCount || 0} device(s)` : 'VAPID keys not configured on server'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <SecondaryButton size="sm" onClick={handleEnableBrowserPush}>Enable Push</SecondaryButton>
                  <input
                    type="checkbox"
                    checked={prefs.channelPreferences.push}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        channelPreferences: { ...prefs.channelPreferences, push: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <div>
                  <span className="font-bold text-[#172033] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-600" /> SMS Alerts
                  </span>
                  <div className="text-[10px] text-[#64748B]">
                    {providerStatus?.smsConfigured ? 'SMS gateway configured' : 'Disabled until SMS gateway credentials are configured'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.channelPreferences.sms}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      channelPreferences: { ...prefs.channelPreferences, sms: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
            </div>
          </div>

          {/* Quiet Hours & Digest Frequency */}
          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#172033] flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" /> Quiet Hours
              </span>
              <input
                type="checkbox"
                checked={prefs.quietHours.enabled}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    quietHours: { ...prefs.quietHours, enabled: e.target.checked },
                  })
                }
                className="w-4 h-4 accent-emerald-600"
              />
            </div>

            {prefs.quietHours.enabled && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-[#64748B] mb-1">Start (24h)</label>
                  <input
                    type="time"
                    value={prefs.quietHours.start}
                    onChange={(e) =>
                      setPrefs({ ...prefs, quietHours: { ...prefs.quietHours, start: e.target.value } })
                    }
                    className="w-full py-1.5 px-2.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#64748B] mb-1">End (24h)</label>
                  <input
                    type="time"
                    value={prefs.quietHours.end}
                    onChange={(e) =>
                      setPrefs({ ...prefs, quietHours: { ...prefs.quietHours, end: e.target.value } })
                    }
                    className="w-full py-1.5 px-2.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold text-[#172033] mb-1">Notification Frequency</label>
              <select
                value={prefs.digestFrequency}
                onChange={(e) => setPrefs({ ...prefs, digestFrequency: e.target.value })}
                className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
              >
                <option value="immediate">Immediate Notifications</option>
                <option value="daily">Daily Summary Digest</option>
                <option value="weekly">Weekly Summary Digest</option>
                <option value="disabled_optional">Disable Optional Notifications</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <PrimaryButton size="sm" isLoading={saving} onClick={handleSave} icon={<Save className="w-4 h-4" />}>
              Save Notification Preferences
            </PrimaryButton>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}

export function NotificationPreferencesPage() {
  return <NotificationPreferencesForm />
}

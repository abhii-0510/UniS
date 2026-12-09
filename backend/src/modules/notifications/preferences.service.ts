import { NotificationPreferenceModel } from '../../models/NotificationPreference.model'
import { isDbConnected } from '../../config/db'
import { AppValidationError } from '../../services/academicService'
import { phase5Store } from './notification.store'
import { NotificationCategory } from './notification.types'

export function isTimeInQuietWindow(startHHMM: string, endHHMM: string, now = new Date()): boolean {
  const curMin = now.getHours() * 60 + now.getMinutes()
  const [sh, sm] = startHHMM.split(':').map(Number)
  const [eh, em] = endHHMM.split(':').map(Number)
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false
  const startMin = sh * 60 + sm
  const endMin = eh * 60 + em
  if (startMin === endMin) return false
  if (startMin < endMin) return curMin >= startMin && curMin < endMin
  // Overnight wraparound e.g. 22:00 -> 07:00
  return curMin >= startMin || curMin < endMin
}

export function mapCategoryToPrefKey(
  category: NotificationCategory
): 'attendance' | 'academic' | 'timetable' | 'announcements' | 'aiReminders' | 'securityMandatory' {
  switch (category) {
    case 'attendance_marked':
    case 'attendance_failed':
    case 'correction_requested':
    case 'correction_resolved':
    case 'low_attendance_warning':
      return 'attendance'
    case 'shortage_prediction':
      return 'aiReminders'
    case 'class_starting_soon':
    case 'class_cancelled_rescheduled':
    case 'timetable_changed':
      return 'timetable'
    case 'academic_reminder':
    case 'examination_notice':
      return 'academic'
    case 'university_announcement':
    case 'admin_update':
      return 'announcements'
    case 'system_security_alert':
    default:
      return 'securityMandatory'
  }
}

function defaultPrefs(userId: string) {
  return {
    userId,
    categoryPreferences: {
      attendance: true,
      academic: true,
      timetable: true,
      announcements: true,
      aiReminders: true,
      securityMandatory: true,
    },
    channelPreferences: {
      inApp: true,
      email: false,
      push: false,
      sms: false,
    },
    quietHours: {
      enabled: false,
      start: '22:00',
      end: '07:00',
    },
    digestFrequency: 'immediate' as const,
    pushSubscriptions: [] as any[],
    updatedAt: new Date(),
  }
}

export const preferencesService = {
  async getPreferences(userId: string) {
    if (isDbConnected()) {
      let doc: any = await NotificationPreferenceModel.findOne({ userId }).lean()
      if (!doc) {
        const created = await NotificationPreferenceModel.create(defaultPrefs(userId))
        doc = created.toJSON()
      }
      return doc
    }

    let found = phase5Store.preferences.find((p) => p.userId === userId)
    if (!found) {
      found = defaultPrefs(userId)
      phase5Store.preferences.push(found)
    }
    return found
  },

  async getSanitizedPreferences(userId: string) {
    const prefs = await this.getPreferences(userId)
    return {
      userId: prefs.userId,
      categoryPreferences: {
        ...prefs.categoryPreferences,
        securityMandatory: true, // Policy-locked mandatory
      },
      channelPreferences: prefs.channelPreferences,
      quietHours: prefs.quietHours,
      digestFrequency: prefs.digestFrequency,
      pushSubscriptionCount: (prefs.pushSubscriptions || []).length,
      updatedAt: prefs.updatedAt,
    }
  },

  async updatePreferences(
    userId: string,
    updates: {
      categoryPreferences?: Partial<ReturnType<typeof defaultPrefs>['categoryPreferences']>
      channelPreferences?: Partial<ReturnType<typeof defaultPrefs>['channelPreferences']>
      quietHours?: Partial<ReturnType<typeof defaultPrefs>['quietHours']>
      digestFrequency?: 'immediate' | 'daily' | 'weekly' | 'disabled_optional'
    }
  ) {
    const current = await this.getPreferences(userId)

    const next = {
      ...current,
      categoryPreferences: {
        ...current.categoryPreferences,
        ...(updates.categoryPreferences || {}),
        securityMandatory: true, // Enforce mandatory university security policy
      },
      channelPreferences: {
        ...current.channelPreferences,
        ...(updates.channelPreferences || {}),
      },
      quietHours: {
        ...current.quietHours,
        ...(updates.quietHours || {}),
      },
      digestFrequency: updates.digestFrequency || current.digestFrequency,
      updatedAt: new Date(),
    }

    if (next.quietHours.start && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.quietHours.start)) {
      throw new AppValidationError('quietHours.start must use HH:MM 24-hour format.', 400)
    }
    if (next.quietHours.end && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.quietHours.end)) {
      throw new AppValidationError('quietHours.end must use HH:MM 24-hour format.', 400)
    }

    if (isDbConnected()) {
      await NotificationPreferenceModel.findOneAndUpdate(
        { userId },
        {
          $set: {
            categoryPreferences: next.categoryPreferences,
            channelPreferences: next.channelPreferences,
            quietHours: next.quietHours,
            digestFrequency: next.digestFrequency,
          },
        },
        { upsert: true, new: true }
      )
      return await this.getSanitizedPreferences(userId)
    }

    const idx = phase5Store.preferences.findIndex((p) => p.userId === userId)
    if (idx === -1) phase5Store.preferences.push(next)
    else phase5Store.preferences[idx] = next

    return await this.getSanitizedPreferences(userId)
  },

  async registerPushSubscription(
    userId: string,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string }; userAgent?: string }
  ) {
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      throw new AppValidationError('Invalid Web Push subscription payload.', 400)
    }

    const prefs = await this.getPreferences(userId)
    const entry = {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
      userAgent: (subscription.userAgent || '').slice(0, 180),
      createdAt: new Date(),
    }

    const filtered = (prefs.pushSubscriptions || []).filter((s: any) => s.endpoint !== entry.endpoint)
    filtered.push(entry)

    if (isDbConnected()) {
      await NotificationPreferenceModel.findOneAndUpdate(
        { userId },
        {
          $set: {
            pushSubscriptions: filtered,
            'channelPreferences.push': true,
          },
        },
        { upsert: true }
      )
    } else {
      prefs.pushSubscriptions = filtered
      prefs.channelPreferences.push = true
      prefs.updatedAt = new Date()
    }

    return await this.getSanitizedPreferences(userId)
  },

  async removePushSubscription(userId: string, endpoint?: string) {
    const prefs = await this.getPreferences(userId)
    const nextSubs = endpoint
      ? (prefs.pushSubscriptions || []).filter((s: any) => s.endpoint !== endpoint)
      : []

    if (isDbConnected()) {
      await NotificationPreferenceModel.findOneAndUpdate(
        { userId },
        {
          $set: {
            pushSubscriptions: nextSubs,
            'channelPreferences.push': nextSubs.length > 0 ? prefs.channelPreferences.push : false,
          },
        }
      )
    } else {
      prefs.pushSubscriptions = nextSubs
      if (nextSubs.length === 0) prefs.channelPreferences.push = false
      prefs.updatedAt = new Date()
    }

    return await this.getSanitizedPreferences(userId)
  },

  /**
   * Evaluates whether a notification should dispatch immediately for a user.
   */
  async evaluateDeliveryPolicy(userId: string, category: NotificationCategory, isMandatory = false) {
    const prefs = await this.getPreferences(userId)
    if (isMandatory || category === 'system_security_alert') {
      return {
        allowInApp: true,
        suppressAll: false,
        channels: ['in_app'] as Array<'in_app' | 'email' | 'push' | 'sms'>,
        prefs,
      }
    }

    if (prefs.digestFrequency === 'disabled_optional') {
      return {
        allowInApp: false,
        suppressAll: true,
        reason: 'Optional notifications disabled by user digest preference',
        channels: [] as Array<'in_app' | 'email' | 'push' | 'sms'>,
        prefs,
      }
    }

    const prefKey = mapCategoryToPrefKey(category)
    if (prefs.categoryPreferences && prefs.categoryPreferences[prefKey] === false) {
      return {
        allowInApp: false,
        suppressAll: true,
        reason: `Category "${prefKey}" disabled in user notification preferences`,
        channels: [] as Array<'in_app' | 'email' | 'push' | 'sms'>,
        prefs,
      }
    }

    const inQuietHours =
      prefs.quietHours?.enabled &&
      isTimeInQuietWindow(prefs.quietHours.start || '22:00', prefs.quietHours.end || '07:00')

    const channels: Array<'in_app' | 'email' | 'push' | 'sms'> = []
    if (prefs.channelPreferences?.inApp !== false) channels.push('in_app')
    // Respect quiet hours & daily/weekly digest deferrals on external push/email/sms pings
    if (!inQuietHours && prefs.digestFrequency === 'immediate') {
      if (prefs.channelPreferences?.email) channels.push('email')
      if (prefs.channelPreferences?.push) channels.push('push')
      if (prefs.channelPreferences?.sms) channels.push('sms')
    }

    return {
      allowInApp: channels.includes('in_app'),
      suppressAll: channels.length === 0,
      inQuietHours,
      channels,
      prefs,
    }
  },
}

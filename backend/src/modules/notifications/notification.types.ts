import { NotificationCategory, NotificationPriority } from '../../models/Notification.model'
import { AnnouncementTargetType } from '../../models/Announcement.model'
import { DeliveryChannel, DeliveryStatus } from '../../models/NotificationDelivery.model'
import { DigestFrequency } from '../../models/NotificationPreference.model'

export type { NotificationCategory, NotificationPriority, AnnouncementTargetType, DeliveryChannel, DeliveryStatus, DigestFrequency }

export interface CreateNotificationInput {
  recipientId: string
  title: string
  message: string
  category: NotificationCategory
  priority?: NotificationPriority
  relatedEntity?: { type: string; id: string; name?: string } | null
  actionUrl?: string | null
  dedupeKey?: string | null
  isMandatory?: boolean
  expiresAt?: Date | string | null
  requestedChannels?: DeliveryChannel[]
}

export interface DispatchTargetSpec {
  targetType: AnnouncementTargetType | 'user'
  targetIds?: string[]
  targetSection?: string | null
  recipientRoleFilter?: 'all' | 'student' | 'faculty'
}

export interface ChannelDispatchResult {
  channel: DeliveryChannel
  status: DeliveryStatus
  providerReference?: string | null
  attempts: number
  errorMessage?: string | null
}

export function sanitizePlainText(input: string, maxLen = 2000): string {
  if (!input || typeof input !== 'string') return ''
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .trim()
    .slice(0, maxLen)
}

/**
 * Allows basic safe inline formatting & HTTPS/relative links in rich announcements
 * while stripping scripts, event handlers, iframes, and dangerous schemes.
 */
export function sanitizeRichAnnouncementContent(input: string, maxLen = 8000): string {
  if (!input || typeof input !== 'string') return ''
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<(?!\/?(?:b|strong|i|em|u|p|br|ul|ol|li|a)(?:\s|>|$))[^>]*>/gi, '')
    .trim()
    .slice(0, maxLen)
}

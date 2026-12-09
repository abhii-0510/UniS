import nodemailer from 'nodemailer'
import webpush from 'web-push'
import { v4 as uuidv4 } from 'uuid'
import { NotificationDeliveryModel, DeliveryChannel, DeliveryStatus } from '../../models/NotificationDelivery.model'
import { isDbConnected } from '../../config/db'
import { phase5Store } from './notification.store'
import { ChannelDispatchResult } from './notification.types'

export type ChannelProviderHook = (params: {
  recipientId: string
  toEmail?: string
  toPhone?: string
  title: string
  message: string
  actionUrl?: string | null
  subscriptions?: any[]
}) => Promise<{ providerReference?: string }>

let emailTestHook: ChannelProviderHook | null = null
let pushTestHook: ChannelProviderHook | null = null
let smsTestHook: ChannelProviderHook | null = null

export function setNotificationChannelTestHooks(hooks: {
  email?: ChannelProviderHook | null
  push?: ChannelProviderHook | null
  sms?: ChannelProviderHook | null
}) {
  if ('email' in hooks) emailTestHook = hooks.email ?? null
  if ('push' in hooks) pushTestHook = hooks.push ?? null
  if ('sms' in hooks) smsTestHook = hooks.sms ?? null
}

function isTransientError(err: any): boolean {
  const msg = String(err?.message || '').toUpperCase()
  const code = String(err?.code || '').toUpperCase()
  return (
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    msg.includes('TIMEOUT') ||
    msg.includes('TEMPORARY') ||
    msg.includes('429') ||
    msg.includes('503')
  )
}

export const notificationChannelsService = {
  getProviderConfigStatus() {
    const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
    const pushConfigured = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
    const smsConfigured = Boolean(process.env.SMS_PROVIDER_URL && process.env.SMS_API_KEY)
    return {
      inApp: true,
      emailConfigured,
      pushConfigured,
      vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
      smsConfigured,
    }
  },

  async persistDeliveryLog(entry: {
    notificationId: string
    recipientId: string
    channel: DeliveryChannel
    status: DeliveryStatus
    providerReference?: string | null
    attempts: number
    errorMessage?: string | null
  }) {
    const record = {
      _id: `del-${uuidv4().slice(0, 8)}`,
      id: '',
      notificationId: entry.notificationId,
      recipientId: entry.recipientId,
      channel: entry.channel,
      status: entry.status,
      providerReference: entry.providerReference || null,
      attempts: entry.attempts,
      lastAttemptAt: new Date(),
      errorMessage: entry.errorMessage || null,
      createdAt: new Date(),
    }
    record.id = record._id

    if (isDbConnected()) {
      try {
        const created = await NotificationDeliveryModel.create({
          notificationId: entry.notificationId,
          recipientId: entry.recipientId,
          channel: entry.channel,
          status: entry.status,
          providerReference: entry.providerReference || null,
          attempts: entry.attempts,
          lastAttemptAt: new Date(),
          errorMessage: entry.errorMessage || null,
        })
        return created.toJSON()
      } catch (_e) {}
    }

    phase5Store.deliveries.unshift(record)
    if (phase5Store.deliveries.length > 1000) phase5Store.deliveries.length = 1000
    return record
  },

  async dispatchChannelWithRetry(
    channel: DeliveryChannel,
    payload: {
      notificationId: string
      recipientId: string
      toEmail?: string
      toPhone?: string
      title: string
      message: string
      actionUrl?: string | null
      subscriptions?: any[]
    }
  ): Promise<ChannelDispatchResult> {
    if (channel === 'in_app') {
      const res: ChannelDispatchResult = {
        channel: 'in_app',
        status: 'delivered',
        providerReference: `socket:${payload.recipientId}`,
        attempts: 1,
        errorMessage: null,
      }
      await this.persistDeliveryLog({ ...payload, ...res })
      return res
    }

    const maxRetries = 2
    let attempts = 0
    let lastError = ''

    while (attempts < maxRetries) {
      attempts += 1
      try {
        if (channel === 'email') {
          if (emailTestHook) {
            const out = await emailTestHook(payload)
            const res: ChannelDispatchResult = {
              channel,
              status: attempts > 1 ? 'retried' : 'sent',
              providerReference: out.providerReference || `smtp-mock-${attempts}`,
              attempts,
              errorMessage: null,
            }
            // Promote confirmed provider response to delivered when provider confirms without error
            if (attempts === 1) res.status = 'delivered'
            else res.status = 'delivered' // Keep retry tracking via attempts > 1!
            await this.persistDeliveryLog({ ...payload, ...res })
            return res
          }

          if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
            throw new Error('Email provider not configured (SMTP_HOST/SMTP_USER/SMTP_PASS missing)')
          }
          if (!payload.toEmail) {
            throw new Error('Recipient email address is unavailable')
          }

          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT || '587', 10),
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          })
          const info = await transporter.sendMail({
            from: process.env.SMTP_FROM || 'UniS Notifications <noreply@unis.campus>',
            to: payload.toEmail,
            subject: `[UniS] ${payload.title}`,
            text: payload.message,
          })
          const res: ChannelDispatchResult = {
            channel: 'email',
            status: 'sent',
            providerReference: info.messageId || 'smtp-sent',
            attempts,
            errorMessage: null,
          }
          await this.persistDeliveryLog({ ...payload, ...res })
          return res
        }

        if (channel === 'push') {
          const subs = payload.subscriptions || []
          if (pushTestHook) {
            const out = await pushTestHook(payload)
            const res: ChannelDispatchResult = {
              channel: 'push',
              status: 'delivered',
              providerReference: out.providerReference || `push-hook-${attempts}`,
              attempts,
              errorMessage: null,
            }
            await this.persistDeliveryLog({ ...payload, ...res })
            return res
          }

          if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
            throw new Error('Web Push VAPID credentials not configured')
          }
          if (subs.length === 0) {
            throw new Error('No browser push subscription registered for recipient')
          }

          webpush.setVapidDetails(
            process.env.VAPID_SUBJECT || 'mailto:support@unis.campus',
            process.env.VAPID_PUBLIC_KEY,
            process.env.VAPID_PRIVATE_KEY
          )

          await Promise.all(
            subs.map((sub) =>
              webpush.sendNotification(
                sub,
                JSON.stringify({
                  title: payload.title,
                  body: payload.message,
                  url: payload.actionUrl || '/',
                })
              )
            )
          )
          const res: ChannelDispatchResult = {
            channel: 'push',
            status: 'sent',
            providerReference: `webpush:${subs.length}`,
            attempts,
            errorMessage: null,
          }
          await this.persistDeliveryLog({ ...payload, ...res })
          return res
        }

        if (channel === 'sms') {
          if (smsTestHook) {
            const out = await smsTestHook(payload)
            const res: ChannelDispatchResult = {
              channel: 'sms',
              status: 'sent',
              providerReference: out.providerReference || 'sms-hook',
              attempts,
              errorMessage: null,
            }
            await this.persistDeliveryLog({ ...payload, ...res })
            return res
          }
          if (!process.env.SMS_PROVIDER_URL || !process.env.SMS_API_KEY) {
            throw new Error('SMS provider disabled until credentials are configured')
          }
          if (!payload.toPhone) {
            throw new Error('Recipient phone number is unavailable')
          }
          const resp = await fetch(process.env.SMS_PROVIDER_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${process.env.SMS_API_KEY}`,
            },
            body: JSON.stringify({ to: payload.toPhone, message: `${payload.title}: ${payload.message}` }),
          })
          if (!resp.ok) throw new Error(`SMS provider HTTP ${resp.status}`)
          const res: ChannelDispatchResult = {
            channel: 'sms',
            status: 'sent',
            providerReference: 'sms-http-ok',
            attempts,
            errorMessage: null,
          }
          await this.persistDeliveryLog({ ...payload, ...res })
          return res
        }
      } catch (err: any) {
        lastError = err?.message || 'Channel dispatch failure'
        if (attempts < maxRetries && isTransientError(err)) {
          // Record intermediate retry attempt before retry loop
          await this.persistDeliveryLog({
            ...payload,
            channel,
            status: 'retried',
            providerReference: null,
            attempts,
            errorMessage: `Retrying transient error: ${lastError}`,
          })
          continue
        }
        break
      }
    }

    const failRes: ChannelDispatchResult = {
      channel,
      status: 'failed',
      providerReference: null,
      attempts,
      errorMessage: lastError,
    }
    await this.persistDeliveryLog({ ...payload, ...failRes })
    return failRes
  },

  async listDeliveries(filters: { notificationId?: string; status?: string; channel?: string; limit?: number } = {}) {
    const limit = Math.min(200, filters.limit || 100)
    if (isDbConnected()) {
      const q: any = {}
      if (filters.notificationId) q.notificationId = filters.notificationId
      if (filters.status) q.status = filters.status
      if (filters.channel) q.channel = filters.channel
      return await NotificationDeliveryModel.find(q).sort({ createdAt: -1 }).limit(limit).lean()
    }

    return phase5Store.deliveries
      .filter((d) => (!filters.notificationId || String(d.notificationId) === filters.notificationId))
      .filter((d) => (!filters.status || d.status === filters.status))
      .filter((d) => (!filters.channel || d.channel === filters.channel))
      .slice(0, limit)
  },
}

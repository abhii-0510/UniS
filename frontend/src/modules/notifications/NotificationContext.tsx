import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../auth/AuthContext'
import { notificationsApi } from '../../services/api'
import { getAttendanceSocket } from '../../services/socket'

export interface LiveNotification {
  _id?: string
  id: string
  recipientId: string
  title: string
  message: string
  category: string
  priority: 'low' | 'normal' | 'high' | 'urgent'
  actionUrl?: string | null
  relatedEntity?: { type: string; id: string; name?: string } | null
  readAt?: string | null
  archivedAt?: string | null
  createdAt: string
}

interface NotificationContextValue {
  notifications: LiveNotification[]
  unreadCount: number
  isLoading: boolean
  refreshNotifications: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: () => Promise<void>
  archiveNotification: (id: string) => Promise<void>
  deleteNotification: (id: string) => Promise<void>
  clearHistory: () => Promise<void>
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined)

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<LiveNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    setIsLoading(true)
    try {
      const res = await notificationsApi.list({ limit: 20, sort: 'newest' })
      if (res.success) {
        setNotifications(res.data || [])
        setUnreadCount(res.unreadCount ?? 0)
      }
    } catch (_e) {
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    refreshNotifications()
  }, [refreshNotifications])

  useEffect(() => {
    if (!user) return
    const socket = getAttendanceSocket()
    if (!socket) return

    const onNew = (payload: { notification: LiveNotification; unreadCount: number }) => {
      if (!payload?.notification) return
      const nId = payload.notification._id || payload.notification.id
      setNotifications((prev) => {
        if (prev.some((x) => (x._id || x.id) === nId)) return prev
        return [payload.notification, ...prev].slice(0, 30)
      })
      if (typeof payload.unreadCount === 'number') {
        setUnreadCount(payload.unreadCount)
      }
      toast(payload.notification.title, { icon: '🔔' })
    }

    const onUnread = (payload: { unreadCount: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        setUnreadCount(payload.unreadCount)
      }
    }

    const onReconnect = () => {
      refreshNotifications()
    }

    socket.on('notification:new', onNew)
    socket.on('notification:unread_count', onUnread)
    socket.on('connect', onReconnect)

    return () => {
      socket.off('notification:new', onNew)
      socket.off('notification:unread_count', onUnread)
      socket.off('connect', onReconnect)
    }
  }, [user, refreshNotifications])

  const markAsRead = async (id: string) => {
    const res = await notificationsApi.markRead(id)
    if (res.success) {
      const readAt = new Date().toISOString()
      setNotifications((prev) =>
        prev.map((n) => ((n._id || n.id) === id ? { ...n, readAt: n.readAt || readAt } : n))
      )
      setUnreadCount(res.data?.unreadCount ?? Math.max(0, unreadCount - 1))
    }
  }

  const markAllAsRead = async () => {
    const res = await notificationsApi.markAllRead()
    if (res.success) {
      const readAt = new Date().toISOString()
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || readAt })))
      setUnreadCount(0)
    }
  }

  const archiveNotification = async (id: string) => {
    const res = await notificationsApi.archive(id)
    if (res.success) {
      setNotifications((prev) => prev.filter((n) => (n._id || n.id) !== id))
      setUnreadCount(res.data?.unreadCount ?? unreadCount)
    }
  }

  const deleteNotification = async (id: string) => {
    const res = await notificationsApi.remove(id)
    if (res.success) {
      setNotifications((prev) => prev.filter((n) => (n._id || n.id) !== id))
      setUnreadCount(res.data?.unreadCount ?? unreadCount)
    }
  }

  const clearHistory = async () => {
    const res = await notificationsApi.clear()
    if (res.success) {
      setNotifications([])
      setUnreadCount(0)
    }
  }

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isLoading,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        archiveNotification,
        deleteNotification,
        clearHistory,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider')
  return ctx
}

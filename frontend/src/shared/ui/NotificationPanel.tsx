import { motion, AnimatePresence } from 'framer-motion'
import { Bell, X, ArrowRight } from 'lucide-react'
import { getNotificationCategoryMeta, formatRelativeTime } from '../../modules/notifications/notificationMeta'
import type { LiveNotification } from '../../modules/notifications/NotificationContext'

export interface NotificationPanelProps {
  isOpen: boolean
  onClose: () => void
  notifications: LiveNotification[]
  unreadCount: number
  onMarkAllRead?: () => void
  onSelectNotification?: (item: LiveNotification) => void
  onOpenCenter?: () => void
}

export function NotificationPanel({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  onMarkAllRead,
  onSelectNotification,
  onOpenCenter,
}: NotificationPanelProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="absolute -right-10 sm:right-0 top-12 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 rounded-2xl bg-white/85 backdrop-blur-2xl border border-white/90 shadow-2xl p-4 z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-bold text-[#172033]">Notifications</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                  {unreadCount} unread
                </span>
              </div>
              <div className="flex items-center gap-2">
                {onMarkAllRead && unreadCount > 0 && (
                  <button
                    onClick={onMarkAllRead}
                    className="text-[11px] text-emerald-600 hover:text-emerald-700 font-semibold"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto mt-1">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No notifications at the moment
                </div>
              ) : (
                notifications.slice(0, 10).map((item) => {
                  const meta = getNotificationCategoryMeta(item.category)
                  const CatIcon = meta.Icon
                  const nid = item._id || item.id
                  return (
                    <button
                      key={nid}
                      onClick={() => onSelectNotification?.(item)}
                      className={`w-full text-left py-3 px-2 flex items-start gap-3 rounded-xl transition-colors hover:bg-slate-50/90 ${
                        !item.readAt ? 'bg-emerald-50/35' : ''
                      }`}
                    >
                      <div className={`mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${meta.bg} ${meta.text}`}>
                        <CatIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-[#172033] truncate">{item.title}</h4>
                          <span className="text-[10px] text-slate-400 flex-shrink-0">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {onOpenCenter && (
              <div className="pt-2.5 mt-1 border-t border-slate-100">
                <button
                  onClick={() => {
                    onClose()
                    onOpenCenter()
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-emerald-50 text-xs font-bold text-[#172033] hover:text-emerald-700 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Open Full Notification Center</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

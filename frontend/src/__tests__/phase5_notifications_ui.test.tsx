// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { NotificationPanel } from '../shared/ui/NotificationPanel'

describe('UniS Phase 5 Notification UI Components', () => {
  it('renders live notification items, unread counter, and dispatches mark-all-read action', () => {
    const onMarkAllRead = vi.fn()
    const onSelect = vi.fn()

    render(
      <NotificationPanel
        isOpen={true}
        onClose={() => {}}
        unreadCount={1}
        onMarkAllRead={onMarkAllRead}
        onSelectNotification={onSelect}
        notifications={[
          {
            id: 'n-live-1',
            recipientId: 'u1',
            title: 'Attendance Recorded (PRESENT)',
            message: 'Your attendance for CS-301 has been recorded.',
            category: 'attendance_marked',
            priority: 'normal',
            createdAt: new Date().toISOString(),
          },
        ]}
      />
    )

    expect(screen.getByText('1 unread')).toBeTruthy()
    expect(screen.getByText('Attendance Recorded (PRESENT)')).toBeTruthy()

    fireEvent.click(screen.getByText('Mark all read'))
    expect(onMarkAllRead).toHaveBeenCalledTimes(1)
  })
})

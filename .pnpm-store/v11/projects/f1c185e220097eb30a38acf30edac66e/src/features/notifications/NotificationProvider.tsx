import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react'

import {
  NotificationContext,
  type AppNotification,
  type NotificationContextValue,
  type NotificationEvent
} from './NotificationContext'

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<
    NotificationContextValue['notifications']
  >([])
  const [preferences, setPreferences] = useState({
    activityReminder: true,
    progressSummary: true,
    systemUpdates: true
  })
  const nextId = useRef(0)
  const publish = useCallback((event: NotificationEvent) => {
    const item: AppNotification = {
      id: ++nextId.current,
      category: event === 'breakReminder' ? 'activity' : 'system',
      event,
      createdAt: Date.now(),
      read: false
    }
    setNotifications((current) => [item, ...current].slice(0, 50))
  }, [])

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      unreadCount: notifications.filter((notification) => !notification.read)
        .length,
      preferences,
      publish,
      markAllRead: () =>
        setNotifications((current) =>
          current.map((notification) => ({ ...notification, read: true }))
        ),
      markRead: (id) =>
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === id
              ? { ...notification, read: true }
              : notification
          )
        ),
      togglePreference: (key) =>
        setPreferences((current) => ({
          ...current,
          [key]: !current[key]
        }))
    }),
    [notifications, preferences, publish]
  )

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  )
}

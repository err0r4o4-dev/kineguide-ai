import { createContext, useContext } from 'react'

export type NotificationCategory = 'activity' | 'system'
export type NotificationEvent = 'breakReminder' | 'sessionSaved'

export type AppNotification = {
  id: number
  category: NotificationCategory
  event: NotificationEvent
  createdAt: number
  read: boolean
}

export type PreferenceKey =
  'activityReminder' | 'progressSummary' | 'systemUpdates'

export type NotificationContextValue = {
  notifications: AppNotification[]
  unreadCount: number
  publish: (event: NotificationEvent) => void
  preferences: Record<PreferenceKey, boolean>
  markAllRead: () => void
  markRead: (id: number) => void
  togglePreference: (key: PreferenceKey) => void
}

export const NotificationContext =
  createContext<NotificationContextValue | null>(null)

export function useNotifications() {
  const value = useContext(NotificationContext)
  if (!value) {
    throw new Error('useNotifications must be used within NotificationProvider')
  }
  return value
}

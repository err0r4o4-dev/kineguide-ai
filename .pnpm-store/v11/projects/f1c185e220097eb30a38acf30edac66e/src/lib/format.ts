import i18n from './i18n'

export function formatDuration(seconds: number, language: string) {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    return i18n.t('common.durationHoursMinutes', {
      lng: language,
      hours,
      minutes: minutes % 60
    })
  }
  return `${minutes}:${remaining.toString().padStart(2, '0')}`
}

export function formatDate(value: string, language: string) {
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}

export function formatTime(value: string | number | Date, language: string) {
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

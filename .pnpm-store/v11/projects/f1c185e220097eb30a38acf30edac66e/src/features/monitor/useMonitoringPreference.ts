import { useOutletContext } from 'react-router'

export function useMonitoringPreference() {
  return useOutletContext<{
    backgroundMonitoringEnabled: boolean
    setBackgroundMonitoringEnabled: (enabled: boolean) => void
  }>()
}

import { useEffect, useState } from 'react'
import type { AppInfo } from '../../../shared/api'

/** The version and the data folder, or null until they are known. */
export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null)

  useEffect(() => {
    let active = true
    window.api.appInfo().then((loaded) => active && setInfo(loaded), console.error)
    return () => {
      active = false
    }
  }, [])

  return info
}

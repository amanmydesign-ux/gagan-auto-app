import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

// Catch the browser's install offer as early as possible, before React mounts.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: window-controls-overlay)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export type DeviceType = 'mobile' | 'tablet' | 'desktop'

export function useDeviceType(): DeviceType {
  const calc = (): DeviceType => {
    const w = window.innerWidth
    const coarse = window.matchMedia('(pointer: coarse)').matches
    if (w < 640) return 'mobile'
    if (w < 1024 || (coarse && w < 1366)) return 'tablet'
    return 'desktop'
  }
  const [t, setT] = useState(calc)
  useEffect(() => {
    const on = () => setT(calc())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return t
}

export function useInstall() {
  const [, force] = useState(0)
  const [installed, setInstalled] = useState(isStandalone())
  useEffect(() => {
    const l = () => {
      force((n) => n + 1)
      setInstalled(isStandalone())
    }
    listeners.add(l)
    const mq = window.matchMedia('(display-mode: standalone)')
    mq.addEventListener('change', l)
    return () => {
      listeners.delete(l)
      mq.removeEventListener('change', l)
    }
  }, [])
  return {
    installed,
    canPrompt: !!deferred,
    /** Shows the browser's own install dialog. Returns false if the browser has none to show. */
    async install(): Promise<boolean> {
      if (!deferred) return false
      await deferred.prompt()
      const choice = await deferred.userChoice
      if (choice.outcome === 'accepted') {
        deferred = null
        notify()
      }
      return true
    },
  }
}

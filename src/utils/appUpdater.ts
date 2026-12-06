import { useEffect, useState } from 'react'

export interface AppUpdateState {
  updateAvailable: boolean
  checking: boolean
  lastCheckedAt: string | null
  error: string | null
}

const CHECK_INTERVAL_MS = 5 * 60 * 1000
const MIN_CHECK_GAP_MS = 15 * 1000
const AUTO_RELOAD_GUARD_KEY = 'jarvis.updater.reloadedHash'

let currentState: AppUpdateState = {
  updateAvailable: false,
  checking: false,
  lastCheckedAt: null,
  error: null,
}

let lastCheckTimestamp = 0
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

function setState(patch: Partial<AppUpdateState>) {
  currentState = { ...currentState, ...patch }
  emit()
}

function extractEntryScriptPath(html: string): string | null {
  const match = html.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']+)["']/i)
  return match?.[1] ?? null
}

function getRunningEntryScriptPath(): string | null {
  if (typeof document === 'undefined') return null
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')
  if (!script) return null
  try {
    return new URL(script.src, window.location.href).pathname
  } catch {
    return script.getAttribute('src')
  }
}

function isUserTyping(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  )
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export async function applyAppUpdate(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' })
      }
      if (reg?.active) {
        reg.active.postMessage({ type: 'CLEAR_SHELL_CACHE' })
      }
      await reg?.update().catch(() => {})
    }

    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((k) => k.startsWith('jarvis-os-shell')).map((k) => caches.delete(k))
      )
    }
  } catch {
    // Fall through to clean reload
  }

  window.location.reload()
}

export async function checkForAppUpdate(options?: {
  force?: boolean
  autoApplyIfSafe?: boolean
}): Promise<boolean> {
  if (typeof window === 'undefined' || !import.meta.env.PROD) {
    setState({ lastCheckedAt: formatTimeNow(), error: null })
    return false
  }

  const now = Date.now()
  if (!options?.force && now - lastCheckTimestamp < MIN_CHECK_GAP_MS) {
    return currentState.updateAvailable
  }
  lastCheckTimestamp = now

  setState({ checking: true, error: null })

  try {
    let foundUpdate = currentState.updateAvailable
    let remoteAssetKey: string | null = null

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) {
        await reg.update().catch(() => {})
        if (reg.waiting || reg.installing) {
          foundUpdate = true
        }
      }
    }

    const res = await fetch(`/index.html?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    })

    if (res.ok) {
      const html = await res.text()
      const remoteEntry = extractEntryScriptPath(html)
      const runningEntry = getRunningEntryScriptPath()
      if (remoteEntry && runningEntry && remoteEntry !== runningEntry) {
        foundUpdate = true
        remoteAssetKey = remoteEntry
      }
    }

    setState({
      updateAvailable: foundUpdate,
      checking: false,
      lastCheckedAt: formatTimeNow(),
      error: null,
    })

    if (foundUpdate && options?.autoApplyIfSafe && !isUserTyping()) {
      const guardKey = remoteAssetKey || 'sw-update'
      const alreadyReloadedFor = sessionStorage.getItem(AUTO_RELOAD_GUARD_KEY)
      if (alreadyReloadedFor !== guardKey) {
        sessionStorage.setItem(AUTO_RELOAD_GUARD_KEY, guardKey)
        await applyAppUpdate()
      }
    }

    return foundUpdate
  } catch {
    setState({
      checking: false,
      lastCheckedAt: formatTimeNow(),
      error: 'Unable to reach server (offline)',
    })
    return false
  }
}

let initialized = false

export function initAppUpdater(): void {
  if (typeof window === 'undefined' || initialized) return
  initialized = true

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          if (reg.waiting) {
            setState({ updateAvailable: true })
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing
            if (!installing) return
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setState({ updateAvailable: true })
              }
            })
          })
          void checkForAppUpdate({ force: true, autoApplyIfSafe: false })
        })
        .catch(() => {})
    })

    let reloadingOnController = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingOnController) return
      reloadingOnController = true
      if (!isUserTyping()) {
        window.location.reload()
      } else {
        setState({ updateAvailable: true })
      }
    })
  }

  // Auto-check & seamlessly apply updates when resuming PC window or iPhone/Android home-screen app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ autoApplyIfSafe: true })
    }
  })

  window.addEventListener('focus', () => {
    void checkForAppUpdate({ autoApplyIfSafe: true })
  })

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ autoApplyIfSafe: false })
    }
  }, CHECK_INTERVAL_MS)
}

export function useAppUpdater(): AppUpdateState & {
  checkNow: () => Promise<boolean>
  applyUpdate: () => Promise<void>
} {
  const [snapshot, setSnapshot] = useState<AppUpdateState>(currentState)

  useEffect(() => {
    const sync = () => setSnapshot(currentState)
    listeners.add(sync)
    return () => {
      listeners.delete(sync)
    }
  }, [])

  return {
    ...snapshot,
    checkNow: () => checkForAppUpdate({ force: true, autoApplyIfSafe: false }),
    applyUpdate: applyAppUpdate,
  }
}

// Przypomnienia: Web Push (iOS 16.4+, tylko apka dodana do ekranu początkowego).
export const VAPID_PUBLIC_KEY = 'BLhClPjoslfOIeiH4yRtYe--Y5933lkxvnQxgod0-0CtMIFgJR92edS6GbZy7PuPnuvQYOseyZ1rmkJ-fcvNVDE'

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export async function subscribe(): Promise<PushSubscription> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Brak zgody na powiadomienia. Włącz je w Ustawieniach iOS → Powiadomienia → HSK 3.')
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) })
}

export async function unsubscribe(): Promise<void> {
  const s = await currentSubscription()
  await s?.unsubscribe()
}

/** Kod do wklejenia: subskrypcja zakodowana w base64. */
export function subscriptionCode(s: PushSubscription): string {
  return btoa(JSON.stringify(s.toJSON()))
}

export async function setBadge(n: number): Promise<void> {
  const nav = navigator as unknown as { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  try {
    if (n > 0) await nav.setAppBadge?.(n)
    else await nav.clearAppBadge?.()
  } catch {
    /* brak zgody: ignorujemy */
  }
}

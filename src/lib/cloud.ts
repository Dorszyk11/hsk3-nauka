// Konto i zapis postępu w chmurze (Supabase).
// Apka zawsze zapisuje najpierw na telefonie (IndexedDB) i działa offline; chmura dostaje zmiany w tle.
// Logujesz się raz na urządzeniu: sesja odświeża się sama i zostaje w pamięci przeglądarki.
import { signal } from '@preact/signals'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from './cloud-config'
import { hasContent, logId, mergeLogs, mergeValue, SYNC_KEYS, type SyncKey, type SyncValues } from './merge'
import { cards, exlog, hooks, intro, logs, persistLocal, prio, readMeta, reports, settings, triage, writeMeta, type StoreKey } from './store'
import type { LogRec } from './types'

export const cloudEnabled = !!(SUPABASE_URL && SUPABASE_KEY)

export const account = signal<{ email: string; id: string } | null>(null)
export const syncState = signal<'off' | 'idle' | 'syncing' | 'error' | 'offline'>('off')
export const lastSync = signal<number | null>(null)
/** Ustawiane, gdy apka otworzyła się z linku „zmień hasło” z maila. */
export const recovering = signal(false)
/** Sesja sprawdzona (żeby nie mignęła prośba o logowanie, gdy już jesteś zalogowany). */
export const cloudReady = signal(false)

const SIGNALS = { cards, settings, triage, intro, exlog, prio, reports } as const
const val = <K extends SyncKey>(k: K) => SIGNALS[k].value as SyncValues[K]
function setVal<K extends SyncKey>(k: K, v: SyncValues[K]) {
  ;(SIGNALS[k] as { value: unknown }).value = v
}

interface Meta {
  uid: string
  /** updated_at z serwera dla każdego klucza, który już znamy */
  seen: Partial<Record<SyncKey, string>>
  /** klucze zmienione na telefonie, jeszcze niewysłane */
  dirty: SyncKey[]
  /** do kiedy pobraliśmy historię powtórek (created_at z serwera) */
  logCursor: string | null
  /** do jakiego czasu historia z tego telefonu jest już w chmurze */
  logPushedT: number
  /** powtórki cofnięte po wysłaniu, do usunięcia w chmurze */
  removed: { t: number; k: string }[]
  lastSync: number | null
}

const META_KEY = 'cloud-meta'
let meta: Meta | null = null
/** licznik zmian dla klucza: wysłana wersja nie kasuje nowszej zmiany zrobionej w trakcie wysyłki */
const version: Partial<Record<SyncKey, number>> = {}

let sb: SupabaseClient | null = null
let clientPromise: Promise<SupabaseClient> | null = null

function client(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'hsk3-auth' },
      })
      return sb
    })
  }
  return clientPromise
}

function freshMeta(uid: string): Meta {
  return { uid, seen: {}, dirty: [], logCursor: null, logPushedT: 0, removed: [], lastSync: null }
}

async function loadMeta(uid: string): Promise<Meta> {
  const m = await readMeta<Meta>(META_KEY)
  if (m && m.uid === uid) return m
  // pierwsze logowanie na tym urządzeniu (albo inne konto): to, co już jest na telefonie, łączymy z chmurą
  const fresh = freshMeta(uid)
  fresh.dirty = SYNC_KEYS.filter((k) => hasContent(k, val(k)))
  return fresh
}

const saveMeta = () => (meta ? writeMeta(META_KEY, meta) : Promise.resolve())

function markDirty(keys: StoreKey[]) {
  if (!meta) return
  let any = false
  for (const k of keys) {
    if (k === 'logs') {
      any = true
      continue
    }
    const sk = k as SyncKey
    version[sk] = (version[sk] ?? 0) + 1
    if (!meta.dirty.includes(sk)) meta.dirty.push(sk)
    any = true
  }
  if (any) {
    void saveMeta()
    schedule()
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
function schedule(ms = 3000) {
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), ms)
}

let running: Promise<void> | null = null
let again = false

/** Synchronizacja: pobierz zmiany z chmury, połącz, wyślij swoje. Bezpieczna do wołania w dowolnej chwili. */
export function sync(): Promise<void> {
  if (!meta || !sb) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = doSync()
    .catch((e) => {
      console.warn('Synchronizacja nie powiodła się', e)
      syncState.value = navigator.onLine === false ? 'offline' : 'error'
    })
    .finally(() => {
      running = null
      if (again) {
        again = false
        schedule(500)
      }
    })
  return running
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

async function doSync(): Promise<void> {
  const m = meta!
  const db = sb!
  syncState.value = 'syncing'

  // 1. stan: które klucze zmieniły się w chmurze od ostatniego razu
  const heads = check(await db.from('state').select('key, updated_at')) as { key: SyncKey; updated_at: string }[]
  const changed = heads.filter((h) => m.seen[h.key] !== h.updated_at).map((h) => h.key)
  if (changed.length) {
    const rows = check(await db.from('state').select('key, value, updated_at').in('key', changed)) as {
      key: SyncKey
      value: never
      updated_at: string
    }[]
    const touched: SyncKey[] = []
    for (const row of rows) {
      // bez await między odczytem a zapisem: zmiana z apki nie może zginąć
      const k = row.key
      const merged = m.dirty.includes(k) ? mergeValue(k, val(k), row.value) : row.value
      setVal(k, merged)
      m.seen[k] = row.updated_at
      touched.push(k)
    }
    if (touched.length) await persistLocal(...touched)
  }

  // 2. historia powtórek z innych urządzeń
  const before = logs.value.length
  let got: (LogRec & { created_at: string })[] = []
  for (let from = 0; ; from += 1000) {
    let q = db.from('review_log').select('t, k, r, s, i, tr, created_at').order('created_at').order('t').range(from, from + 999)
    if (m.logCursor) q = q.gte('created_at', m.logCursor)
    const page = check(await q) as (LogRec & { created_at: string })[]
    got = got.concat(page)
    if (page.length < 1000) break
  }
  if (got.length) {
    const removed = new Set(m.removed.map(logId))
    const remote = got.filter((l) => !removed.has(logId(l))).map(({ created_at: _c, tr, ...l }) => (tr ? { ...l, tr: 1 as const } : l))
    logs.value = mergeLogs(logs.value, remote)
    m.logCursor = got[got.length - 1].created_at
    if (logs.value.length !== before) await persistLocal('logs')
  }

  // 3. wysyłka zmienionych kluczy
  for (const k of [...m.dirty]) {
    const v = version[k] ?? 0
    const res = check(await db.from('state').upsert({ key: k, value: val(k) }, { onConflict: 'user_id,key' }).select('key, updated_at')) as {
      updated_at: string
    }[]
    m.seen[k] = res[0]?.updated_at ?? m.seen[k]
    if ((version[k] ?? 0) === v) m.dirty = m.dirty.filter((x) => x !== k)
  }

  // 4. cofnięte powtórki, które zdążyły już trafić do chmury
  for (const r of [...m.removed]) {
    check(await db.from('review_log').delete().eq('t', r.t).eq('k', r.k))
    m.removed = m.removed.filter((x) => logId(x) !== logId(r))
  }

  // 5. nowe powtórki z tego telefonu
  const fresh = logs.value.filter((l) => l.t > m.logPushedT)
  for (let i = 0; i < fresh.length; i += 500) {
    const chunk = fresh.slice(i, i + 500).map((l) => ({ t: l.t, k: l.k, r: l.r, s: l.s, i: l.i, tr: l.tr ?? null }))
    check(await db.from('review_log').upsert(chunk, { onConflict: 'user_id,t,k', ignoreDuplicates: true }))
    m.logPushedT = Math.max(m.logPushedT, ...chunk.map((c) => c.t))
  }

  m.lastSync = Date.now()
  lastSync.value = m.lastSync
  await saveMeta()
  syncState.value = 'idle'
}

async function onSignedIn(id: string, email: string) {
  account.value = { id, email }
  meta = await loadMeta(id)
  lastSync.value = meta.lastSync
  await saveMeta()
  await sync()
}

function onSignedOut() {
  account.value = null
  meta = null
  // przy następnym logowaniu to, co zmieni się w międzyczasie na telefonie, zostanie połączone z chmurą
  void writeMeta(META_KEY, null)
  syncState.value = 'off'
  lastSync.value = null
}

/** Start przy otwarciu apki: przywraca zapamiętaną sesję i synchronizuje. */
export async function initCloud(): Promise<void> {
  if (!cloudEnabled) return
  hooks.changed = markDirty
  hooks.logRemoved = (l) => {
    if (meta && l.t <= meta.logPushedT) {
      meta.removed.push({ t: l.t, k: l.k })
      void saveMeta()
      schedule()
    }
  }
  const fromEmailLink = /access_token=|type=recovery/.test(location.hash)
  const db = await client()
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovering.value = true
    if (event === 'SIGNED_OUT') onSignedOut()
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session && meta?.uid !== session.user.id) {
      account.value = { id: session.user.id, email: session.user.email ?? '' }
      // poza callbackiem: supabase-js nie lubi await w środku
      setTimeout(() => void onSignedIn(session.user.id, session.user.email ?? ''), 0)
    }
  })
  await db.auth.getSession()
  cloudReady.value = true
  if (fromEmailLink) history.replaceState(null, '', location.pathname + location.search + (recovering.value ? '#/account/password' : '#/today'))
  document.addEventListener('visibilitychange', () => {
    if (!account.value) return
    if (document.visibilityState === 'visible') schedule(300)
    else void sync()
  })
  window.addEventListener('online', () => account.value && schedule(300))
}

const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, 'Zły e-mail albo hasło.'],
  [/already registered|already exists/i, 'To konto już istnieje. Zaloguj się.'],
  [/database error saving new user|jest już konto/i, 'Na tej apce jest już konto. Zaloguj się na nie.'],
  [/at least (\d+) characters/i, 'Hasło musi mieć co najmniej $1 znaków.'],
  [/email not confirmed/i, 'Najpierw potwierdź adres e-mail (link w mailu), potem zaloguj się.'],
  [/rate limit|too many/i, 'Za dużo prób w krótkim czasie. Spróbuj za kilka minut.'],
  [/error sending confirmation/i, 'Nie udało się wysłać maila z potwierdzeniem. W panelu Supabase wyłącz „Confirm email” i spróbuj jeszcze raz.'],
  [/error sending/i, 'Nie udało się wysłać maila. Spróbuj za kilka minut.'],
  [/invalid.*email|unable to validate email/i, 'To nie wygląda na poprawny adres e-mail.'],
  [/failed to fetch|network|load failed/i, 'Brak połączenia z internetem.'],
]

export function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  for (const [re, text] of MESSAGES) {
    const m = msg.match(re)
    if (m) return text.replace('$1', m[1] ?? '')
  }
  return `Coś poszło nie tak: ${msg}`
}

export async function signIn(email: string, password: string): Promise<void> {
  const db = await client()
  const { error } = await db.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw error
}

/** Zakłada konto. Zwraca false, gdy trzeba jeszcze potwierdzić adres w mailu. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const db = await client()
  const { data, error } = await db.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: appUrl() } })
  if (error) throw error
  return !!data.session
}

export async function signOut(): Promise<void> {
  const db = await client()
  await sync()
  await db.auth.signOut({ scope: 'local' })
}

export async function sendReset(email: string): Promise<void> {
  const db = await client()
  const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() })
  if (error) throw error
}

export async function setNewPassword(password: string): Promise<void> {
  const db = await client()
  const { error } = await db.auth.updateUser({ password })
  if (error) throw error
  recovering.value = false
}

/** Zerowanie postępu: kasuje też kopię w chmurze. */
export async function wipeRemote(): Promise<void> {
  if (!account.value || !sb) return
  check(await sb.from('review_log').delete().gte('t', 0))
  check(await sb.from('state').delete().in('key', [...SYNC_KEYS]))
  if (meta) {
    meta = { ...freshMeta(meta.uid), lastSync: meta.lastSync }
    await saveMeta()
  }
}

function appUrl(): string {
  return location.origin + location.pathname
}

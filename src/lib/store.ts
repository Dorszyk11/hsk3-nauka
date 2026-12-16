import { signal } from '@preact/signals'
import { createStore, get, set, setMany, getMany, clear } from 'idb-keyval'
import { RESCUE } from './core'
import { DEFAULT_SETTINGS } from './defaults'
import type { CardRec, DayPlan, ExLog, LogRec, Report, SavedLesson, Settings } from './types'

export const IDB_NAME = 'hsk3-nauka'
export const IDB_STORE = 'kv'
const db = typeof indexedDB !== 'undefined' ? createStore(IDB_NAME, IDB_STORE) : undefined

export { DEFAULT_SETTINGS }

export const cards = signal<Record<string, CardRec>>({})
export const logs = signal<LogRec[]>([])
export const settings = signal<Settings>(DEFAULT_SETTINGS)
export const triage = signal<Record<number, 'k' | 'u'>>({})
/** Ile nowych słów wprowadzono danego dnia (historia; cel dnia liczy lekcje). */
export const intro = signal<Record<string, number>>({})
export const exlog = signal<ExLog[]>([])
export const prio = signal<number[]>([])
export const reports = signal<Report[]>([])
export const loaded = signal(false)
/** Lekcja w toku. Tylko na tym urządzeniu: nie idzie do chmury. */
export const lesson = signal<SavedLesson | null>(null)
/** Ile lekcji skończono w danym dniu nauki. Tylko na tym urządzeniu. */
export const lessonsDone = signal<{ day: string; n: number }>({ day: '', n: 0 })

const KEYS = ['cards', 'logs', 'settings', 'triage', 'intro', 'exlog', 'prio', 'reports'] as const
export type StoreKey = (typeof KEYS)[number]
const SIGNALS = { cards, logs, settings, triage, intro, exlog, prio, reports } as const

export async function loadAll(): Promise<void> {
  if (db) {
    const vals = await getMany([...KEYS], db)
    KEYS.forEach((k, i) => {
      const v = vals[i]
      if (v === undefined) return
      if (k === 'settings') settings.value = { ...DEFAULT_SETTINGS, ...(v as Partial<Settings>) }
      else (SIGNALS[k] as { value: unknown }).value = v
    })
    const [l, d] = await getMany(['lesson', 'lessonsDone'], db)
    lesson.value = (l as SavedLesson | undefined) ?? null
    if (d) lessonsDone.value = d as { day: string; n: number }
  }
  loaded.value = true
}

/** Powiadomienia dla synchronizacji z chmurą (ustawiane w cloud.ts). */
export const hooks: { changed: (keys: StoreKey[]) => void; logRemoved: (log: LogRec) => void } = {
  changed: () => {},
  logRemoved: () => {},
}

let chain: Promise<unknown> = Promise.resolve()
/** Zapis kolejno, żeby starszy zapis nie nadpisał nowszego. Zmiana z apki trafia też do chmury. */
export function persist(...keys: StoreKey[]): Promise<unknown> {
  hooks.changed(keys)
  return persistLocal(...keys)
}

/** Zapis tylko na urządzeniu (np. dane, które właśnie przyszły z chmury). */
export function persistLocal(...keys: StoreKey[]): Promise<unknown> {
  if (!db) return Promise.resolve()
  const entries = keys.map((k) => [k, (SIGNALS[k] as { value: unknown }).value] as [IDBValidKey, unknown])
  chain = chain.then(() => setMany(entries, db)).catch((e) => console.error('Zapis nie powiódł się', e))
  return chain
}

/** Zapis lekcji w toku po każdej karcie (`null` = brak lekcji). Bez chmury. */
export function saveLesson(l: SavedLesson | null): Promise<unknown> {
  lesson.value = l
  if (!db) return Promise.resolve()
  chain = chain.then(() => set('lesson', l, db)).catch((e) => console.error('Zapis lekcji nie powiódł się', e))
  return chain
}

/** Koniec lekcji: licznik lekcji dnia +1, zapis lekcji znika. Lekcja za wczoraj zalicza wczoraj, a nie dzisiejszy cel. */
export function finishLesson({ day, rescue }: Pick<SavedLesson, 'day' | 'rescue'>, at = Date.now()): Promise<unknown> {
  if (rescue) {
    exlog.value = [...exlog.value, { t: at, kind: RESCUE, ok: 1, n: 1, day: rescue.day, from: rescue.from }]
    void persist('exlog')
    return saveLesson(null)
  }
  const n = lessonsDone.value.day === day ? lessonsDone.value.n + 1 : 1
  lessonsDone.value = { day, n }
  lesson.value = null
  if (!db) return Promise.resolve()
  const done = lessonsDone.value
  chain = chain
    .then(() => setMany([['lessonsDone', done], ['lesson', null]], db))
    .catch((e) => console.error('Zapis lekcji nie powiódł się', e))
  return chain
}

export async function readMeta<T>(key: string): Promise<T | undefined> {
  return db ? get<T>(key, db) : undefined
}

export async function writeMeta(key: string, value: unknown): Promise<void> {
  if (db) await set(key, value, db)
}

export async function savePlan(plan: DayPlan): Promise<void> {
  if (db) await set('plan', plan, db)
}

export async function readPlan(): Promise<DayPlan | undefined> {
  return db ? get<DayPlan>('plan', db) : undefined
}

export function snapshot() {
  return {
    app: 'hsk3-nauka',
    version: 1,
    exportedAt: new Date().toISOString(),
    cards: cards.value,
    logs: logs.value,
    settings: settings.value,
    triage: triage.value,
    intro: intro.value,
    exlog: exlog.value,
    prio: prio.value,
    reports: reports.value,
  }
}

export type Snapshot = ReturnType<typeof snapshot>

export function isSnapshot(x: unknown): x is Snapshot {
  const s = x as Snapshot
  return !!s && typeof s === 'object' && s.app === 'hsk3-nauka' && typeof s.cards === 'object' && Array.isArray(s.logs)
}

export async function restore(s: Snapshot): Promise<void> {
  cards.value = s.cards ?? {}
  logs.value = s.logs ?? []
  settings.value = { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) }
  triage.value = s.triage ?? {}
  intro.value = s.intro ?? {}
  exlog.value = s.exlog ?? []
  prio.value = s.prio ?? []
  reports.value = s.reports ?? []
  await saveLesson(null)
  await persist(...KEYS)
}

export async function resetAll(): Promise<void> {
  if (db) await clear(db)
  cards.value = {}
  logs.value = []
  triage.value = {}
  intro.value = {}
  exlog.value = []
  prio.value = []
  reports.value = []
  lesson.value = null
  lessonsDone.value = { day: '', n: 0 }
  await persist(...KEYS)
}

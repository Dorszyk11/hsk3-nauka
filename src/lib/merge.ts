// Łączenie postępu z telefonu i z chmury, gdy oba zmieniły się od ostatniej synchronizacji
// (np. nauka offline na dwóch urządzeniach). Gdy zmieniła się tylko jedna strona, sync bierze ją w całości.
import { DEFAULT_SETTINGS } from './defaults'
import type { CardRec, ExLog, LogRec, Report, Settings } from './types'

export const SYNC_KEYS = ['cards', 'settings', 'triage', 'intro', 'exlog', 'prio', 'reports'] as const
export type SyncKey = (typeof SYNC_KEYS)[number]

export interface SyncValues {
  cards: Record<string, CardRec>
  settings: Settings
  triage: Record<number, 'k' | 'u'>
  intro: Record<string, number>
  exlog: ExLog[]
  prio: number[]
  reports: Report[]
}

/** Nowsza wersja karty: więcej powtórek, a przy remisie późniejsza ostatnia powtórka i termin. */
function newerCard(a: CardRec, b: CardRec): CardRec {
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b
  const la = a.last_review ?? 0
  const lb = b.last_review ?? 0
  if (la !== lb) return la > lb ? a : b
  return a.due >= b.due ? a : b
}

function unionBy<T>(a: T[], b: T[], id: (x: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const x of [...a, ...b]) {
    const k = id(x)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(x)
  }
  return out
}

export function mergeValue<K extends SyncKey>(key: K, local: SyncValues[K], remote: SyncValues[K]): SyncValues[K] {
  switch (key) {
    case 'cards': {
      const l = local as SyncValues['cards']
      const r = remote as SyncValues['cards']
      const out: Record<string, CardRec> = { ...r }
      for (const [k, c] of Object.entries(l)) out[k] = out[k] ? newerCard(c, out[k]) : c
      return out as SyncValues[K]
    }
    case 'settings':
      // ustawienia: wygrywa to urządzenie, na którym właśnie coś zmieniono
      return { ...DEFAULT_SETTINGS, ...(remote as Settings), ...(local as Settings) } as SyncValues[K]
    case 'triage':
      return { ...(remote as SyncValues['triage']), ...(local as SyncValues['triage']) } as SyncValues[K]
    case 'intro': {
      const out = { ...(remote as SyncValues['intro']) }
      for (const [d, n] of Object.entries(local as SyncValues['intro'])) out[d] = Math.max(n, out[d] ?? 0)
      return out as SyncValues[K]
    }
    case 'exlog':
      return unionBy(local as ExLog[], remote as ExLog[], (x) => `${x.t}|${x.kind}`).sort((a, b) => a.t - b.t) as SyncValues[K]
    case 'reports':
      return unionBy(local as Report[], remote as Report[], (x) => `${x.t}|${x.ref}`).sort((a, b) => a.t - b.t) as SyncValues[K]
    case 'prio':
      return unionBy(local as number[], remote as number[], String) as SyncValues[K]
  }
  return local
}

/** Czy lokalna wartość niesie postęp (pusta świeża instalacja nie może nadpisać chmury). */
export function hasContent<K extends SyncKey>(key: K, v: SyncValues[K]): boolean {
  if (key === 'settings') return JSON.stringify({ ...DEFAULT_SETTINGS, ...(v as Settings) }) !== JSON.stringify(DEFAULT_SETTINGS)
  if (Array.isArray(v)) return v.length > 0
  return !!v && Object.keys(v as object).length > 0
}

export const logId = (l: Pick<LogRec, 't' | 'k'>) => `${l.t}|${l.k}`

export function mergeLogs(local: LogRec[], remote: LogRec[]): LogRec[] {
  return unionBy(local, remote, logId).sort((a, b) => a.t - b.t)
}

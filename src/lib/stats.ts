import { addDays, dayKey, DAY_MS, endOfStudyDay, streakDays } from './core'
import type { CardRec, LogRec, Word } from './types'

export interface DayCount {
  day: string
  reviews: number
  fresh: number
}

/** Powtórki i nowe słowa dzień po dniu, ostatnie `n` dni (z dzisiejszym). */
export function perDayCounts(logs: LogRec[], today: string, n: number): DayCount[] {
  const map = new Map<string, DayCount>()
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i)
    map.set(day, { day, reviews: 0, fresh: 0 })
  }
  for (const l of logs) {
    const d = map.get(dayKey(l.t))
    if (!d) continue
    if (l.s === 0 && !l.tr) d.fresh++
    else d.reviews++
  }
  return [...map.values()]
}

export function streak(logs: LogRec[], today: string): number {
  return streakDays(studiedDays(logs), today)
}

export function studiedDays(logs: LogRec[]): Set<string> {
  return new Set(logs.map((l) => dayKey(l.t)))
}

/** Trafność: odsetek powtórek (nie pierwszych pokazów), w których słowo było pamiętane. */
export function accuracy(logs: LogRec[], since = 0): { ok: number; n: number } {
  let ok = 0
  let n = 0
  for (const l of logs) {
    if (l.t < since || l.s === 0 || l.tr) continue
    n++
    if (l.r > 1) ok++
  }
  return { ok, n }
}

/** Ile kart przypada na każdy z następnych `n` dni (dzień 0 = dziś, z zaległymi). */
export function forecast(cards: Record<string, CardRec>, now: number, n: number): number[] {
  const out = new Array(n).fill(0)
  const end0 = endOfStudyDay(now)
  for (const k in cards) {
    const due = cards[k].due
    const idx = due < end0 ? 0 : Math.floor((due - end0) / DAY_MS) + 1
    if (idx < n) out[idx]++
  }
  return out
}

export interface LevelProgress {
  level: 1 | 2 | 3
  total: number
  known: number // ma kartę albo oznaczone „znam”
  mastered: number
}

export function levelProgress(words: Word[], cards: Record<string, CardRec>): LevelProgress[] {
  return ([1, 2, 3] as const).map((level) => {
    const ws = words.filter((w) => w.l === level)
    let known = 0
    let mastered = 0
    for (const w of ws) {
      const c = cards[String(w.id)]
      if (!c) continue
      known++
      if (c.state === 2 && c.scheduled_days >= 21) mastered++
    }
    return { level, total: ws.length, known, mastered }
  })
}

/**
 * Historia: ile słów poznanych i utrwalonych na koniec każdego z ostatnich `n` dni.
 * Odtwarzana z historii powtórek (odstęp po ocenie >= 21 dni = utrwalone).
 */
export function history(logs: LogRec[], today: string, n: number): { day: string; known: number; mastered: number }[] {
  const days: string[] = []
  for (let i = n - 1; i >= 0; i--) days.push(addDays(today, -i))
  const sorted = [...logs].filter((l) => !l.k.endsWith('p')).sort((a, b) => a.t - b.t)
  const known = new Set<string>()
  const last = new Map<string, number>()
  const out: { day: string; known: number; mastered: number }[] = []
  let p = 0
  for (const day of days) {
    while (p < sorted.length && dayKey(sorted[p].t) <= day) {
      known.add(sorted[p].k)
      last.set(sorted[p].k, sorted[p].i)
      p++
    }
    let m = 0
    for (const v of last.values()) if (v >= 21) m++
    out.push({ day, known: known.size, mastered: m })
  }
  return out
}

/** Najtrudniejsze słowa: najwięcej zapomnień. */
export function hardest(cards: Record<string, CardRec>, limit: number): { key: string; lapses: number }[] {
  return Object.entries(cards)
    .filter(([, c]) => c.lapses > 0)
    .sort((a, b) => b[1].lapses - a[1].lapses || a[1].stability - b[1].stability)
    .slice(0, limit)
    .map(([key, c]) => ({ key, lapses: c.lapses }))
}

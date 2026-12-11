import { daysBetween } from './core'
import type { CardRec, Settings, Word } from './types'

const TIER_ORDER: Record<string, number> = { A: 0, B: 1, C: 2, S: 3 }

export function isL12(w: Word): boolean {
  return w.l === 1 || w.l === 2
}

/**
 * Kolejka nowych słów:
 * 1) słowa, które ktoś kazał uczyć „teraz” (z listy słów),
 * 2) słowa z HSK 1–2 oznaczone w przeglądzie jako „nie znam”,
 * 3) HSK 3: najpierw grupa A, potem B, potem C, w oficjalnej kolejności.
 * Nieprzejrzane słowa z HSK 1–2 nie wchodzą do kolejki: trafiają do nauki przez szybki przegląd.
 */
export function newQueue(
  words: Word[],
  cards: Record<string, CardRec>,
  triage: Record<number, 'k' | 'u'>,
  prio: number[],
): number[] {
  const byId = new Map(words.map((w) => [w.id, w]))
  const seen = new Set<number>()
  const out: number[] = []
  const push = (id: number) => {
    if (seen.has(id) || cards[String(id)]) return
    seen.add(id)
    out.push(id)
  }
  for (const id of prio) if (byId.has(id)) push(id)
  for (const w of words) if (isL12(w) && triage[w.id] === 'u') push(w.id)
  const l3 = words.filter((w) => w.l === 3).sort((a, b) => TIER_ORDER[a.t] - TIER_ORDER[b.t] || a.id - b.id)
  for (const w of l3) push(w.id)
  return out
}

/** Słowa HSK 1–2 jeszcze nieprzejrzane (bez karty i bez decyzji). */
export function triageQueue(words: Word[], cards: Record<string, CardRec>, triage: Record<number, 'k' | 'u'>): Word[] {
  return words.filter((w) => isL12(w) && triage[w.id] === undefined && !cards[String(w.id)])
}

export const MIN_PER_DAY = 5
export const MAX_PER_DAY = 60
/** Ostatnie dni przed egzaminem zostają na same powtórki. */
export const REVIEW_BUFFER_DAYS = 5

/** Ile nowych słów dziennie: ręcznie albo tak, żeby zdążyć przed egzaminem. */
export function perDay(settings: Settings, remaining: number, today: string): number {
  if (settings.newMode === 'manual' || !settings.examDate) return settings.newPerDay
  const days = daysBetween(today, settings.examDate) - REVIEW_BUFFER_DAYS
  if (days <= 0) return Math.min(remaining, MAX_PER_DAY)
  const need = Math.ceil(remaining / days)
  return Math.max(MIN_PER_DAY, Math.min(MAX_PER_DAY, need))
}

export function daysToExam(settings: Settings, today: string): number | null {
  if (!settings.examDate) return null
  return daysBetween(today, settings.examDate)
}

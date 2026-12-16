import { daysBetween, LESSON_NEW } from './core'
import type { CardRec, Settings, Word } from './types'

const TIER_ORDER: Record<string, number> = { A: 0, B: 1, C: 2, S: 3 }

export function isL12(w: Word): boolean {
  return w.l === 1 || w.l === 2
}

/**
 * Kolejka nowych słów:
 * 1) słowa, które ktoś kazał uczyć „teraz” (z listy słów),
 * 2) z kolejnością tematów (`order`): słowa tematów po kolei, potem słowa spoza tematów;
 *    bez niej: HSK 1–2 oznaczone w przeglądzie jako „nie znam”, potem HSK 3 grupami A → B → C.
 * Nieprzejrzane słowa z HSK 1–2 nie wchodzą do kolejki: trafiają do nauki przez szybki przegląd.
 */
export function newQueue(
  words: Word[],
  cards: Record<string, CardRec>,
  triage: Record<number, 'k' | 'u'>,
  prio: number[],
  order?: number[],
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
  const eligible = (w: Word) => !isL12(w) || triage[w.id] === 'u'
  if (order) {
    for (const id of order) {
      const w = byId.get(id)
      if (w && eligible(w)) push(id)
    }
    for (const w of words) if (eligible(w)) push(w.id)
    return out
  }
  for (const w of words) if (isL12(w) && triage[w.id] === 'u') push(w.id)
  const l3 = words.filter((w) => w.l === 3).sort((a, b) => TIER_ORDER[a.t] - TIER_ORDER[b.t] || a.id - b.id)
  for (const w of l3) push(w.id)
  return out
}

/** Grupa słów „ucz teraz” (z listy słów): osobne lekcje „Wybrane słowa” przed tematami. */
export const PRIO_GROUP = 'prio'

/** Najmniej słów w lekcji z nowymi słowami: krótsze końcówki tematów łączą się z następnym tematem. */
export const MIN_LESSON = 3

/**
 * Kolejka nowych słów podzielona na lekcje. Kolejne słowa tej samej grupy (temat albo
 * „ucz teraz”) dzielone po równo na lekcje do `size` słów (12 słów → 4 + 4 + 4, nie 5 + 5 + 2). Grupa krótsza niż
 * 3 słowa łączy się z następną (inaczej np. bez przeglądu HSK 1–2 temat ma 1 słowo z HSK 3 i lekcja miałaby jedno
 * słowo); słowa „ucz teraz” to zawsze osobna lekcja, choćby z 1 słowem (dopełniają ją zadania utrwalające).
 */
export function splitLessons(queue: number[], groupOf: (id: number) => string, size = LESSON_NEW): number[][] {
  const out: number[][] = []
  let i = 0
  while (i < queue.length) {
    let j = i
    // jedna grupa, a gdy ma mniej niż 3 słowa, także następne; „ucz teraz” zawsze osobno
    while (j < queue.length && j - i < MIN_LESSON) {
      const g = groupOf(queue[j])
      if (j > i && (g === PRIO_GROUP || groupOf(queue[i]) === PRIO_GROUP)) break
      while (j < queue.length && groupOf(queue[j]) === g) j++
    }
    const run = queue.slice(i, j)
    const k = Math.ceil(run.length / size)
    const base = Math.floor(run.length / k)
    let at = 0
    for (let c = 0; c < k; c++) {
      const n = base + (c < run.length % k ? 1 : 0)
      out.push(run.slice(at, at + n))
      at += n
    }
    i = j
  }
  return out
}

/** Temat lekcji: grupa większości jej słów (przy remisie pierwsza). */
export function lessonTopic(ids: number[], groupOf: (id: number) => string): string | undefined {
  const count = new Map<string, number>()
  for (const id of ids) count.set(groupOf(id), (count.get(groupOf(id)) ?? 0) + 1)
  let best: string | undefined
  for (const [g, n] of count) if (best === undefined || n > count.get(best)!) best = g
  return best
}

/** Słowa HSK 1–2 jeszcze nieprzejrzane (bez karty i bez decyzji). */
export function triageQueue(words: Word[], cards: Record<string, CardRec>, triage: Record<number, 'k' | 'u'>): Word[] {
  return words.filter((w) => isL12(w) && triage[w.id] === undefined && !cards[String(w.id)])
}

export function daysToExam(settings: Settings, today: string): number | null {
  if (!settings.examDate) return null
  return daysBetween(today, settings.examDate)
}

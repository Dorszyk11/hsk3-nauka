import { dueKeys } from './core'
import { STEP_GAP, type Step } from './learn'
import type { CardRec } from './types'

export interface QItem {
  key: string
  wordId: number
  dir: 'r' | 'p'
  /** Słowo jeszcze bez karty FSRS (kroki poznanie / wybór / kafelki). */
  isNew: boolean
  step: Step
  /** Pomyłki w krokach tego słowa w tej sesji. */
  miss: number
  /** Użyta podpowiedź (pinyin) przy wpisywaniu. */
  hinted?: boolean
}

export function parseKey(key: string): { wordId: number; dir: 'r' | 'p' } {
  return key.endsWith('p') ? { wordId: Number(key.slice(0, -1)), dir: 'p' } : { wordId: Number(key), dir: 'r' }
}

/**
 * Kolejka sesji: zaległe powtórki (od najstarszych), co czwarta pozycja to nowe słowo (krok „poznanie”).
 * W trybie geniusz karta w drugą stronę (`12p`) odpada, gdy w sesji jest już karta tego słowa (`12`):
 * obie pytają wtedy o to samo.
 */
export function buildQueue(
  cards: Record<string, CardRec>,
  newIds: number[],
  now: number,
  opts: { genius?: boolean; maxReviews?: number } = {},
): QItem[] {
  let keys = dueKeys(cards, now)
  if (opts.genius) {
    const has = new Set(keys)
    keys = keys.filter((k) => !(k.endsWith('p') && has.has(k.slice(0, -1))))
  }
  const due: QItem[] = keys
    .slice(0, opts.maxReviews ?? 400)
    .map((key) => ({ key, ...parseKey(key), isNew: false, step: 'review', miss: 0 }))
  const fresh: QItem[] = newIds.map((id) => ({ key: String(id), wordId: id, dir: 'r', isNew: true, step: 'intro', miss: 0 }))
  const out: QItem[] = []
  let i = 0
  let j = 0
  while (i < due.length || j < fresh.length) {
    for (let c = 0; c < 3 && i < due.length; c++) out.push(due[i++])
    if (j < fresh.length) out.push(fresh[j++])
  }
  return out
}

/** Następny krok (albo powtórka kroku po pomyłce) wraca kilka pozycji dalej, przy krótkiej kolejce na koniec. */
export function scheduleStep(rest: QItem[], item: QItem, step: Step, gap = STEP_GAP): QItem[] {
  const next = rest.slice()
  next.splice(Math.min(next.length, gap), 0, { ...item, step })
  return next
}

/** Karta wraca w tej samej sesji, jeśli jej termin wypada w ciągu 20 minut. */
export const REQUEUE_WITHIN_MS = 20 * 60_000

export function requeue(queue: QItem[], item: QItem, rec: CardRec, now: number): QItem[] {
  if (rec.due - now > REQUEUE_WITHIN_MS) return queue
  const pos = Math.min(queue.length, rec.due - now < 2 * 60_000 ? 3 : 6)
  const next = queue.slice()
  next.splice(pos, 0, { ...item, isNew: false, step: 'review', miss: 0 })
  return next
}

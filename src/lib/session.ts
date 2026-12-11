import { dueKeys } from './core'
import type { CardRec } from './types'

export interface QItem {
  key: string
  wordId: number
  dir: 'r' | 'p'
  isNew: boolean
}

export function parseKey(key: string): { wordId: number; dir: 'r' | 'p' } {
  return key.endsWith('p') ? { wordId: Number(key.slice(0, -1)), dir: 'p' } : { wordId: Number(key), dir: 'r' }
}

/** Kolejka sesji: zaległe powtórki (od najstarszych), co trzecia pozycja to nowe słowo. */
export function buildQueue(cards: Record<string, CardRec>, newIds: number[], now: number, maxReviews = 400): QItem[] {
  const due = dueKeys(cards, now)
    .slice(0, maxReviews)
    .map((key) => ({ key, ...parseKey(key), isNew: false }))
  const fresh: QItem[] = newIds.map((id) => ({ key: String(id), wordId: id, dir: 'r', isNew: true }))
  const out: QItem[] = []
  let i = 0
  let j = 0
  while (i < due.length || j < fresh.length) {
    for (let c = 0; c < 3 && i < due.length; c++) out.push(due[i++])
    if (j < fresh.length) out.push(fresh[j++])
  }
  return out
}

/** Karta wraca w tej samej sesji, jeśli jej termin wypada w ciągu 20 minut. */
export const REQUEUE_WITHIN_MS = 20 * 60_000

export function requeue(queue: QItem[], item: QItem, rec: CardRec, now: number): QItem[] {
  if (rec.due - now > REQUEUE_WITHIN_MS) return queue
  const pos = Math.min(queue.length, rec.due - now < 2 * 60_000 ? 3 : 6)
  const next = queue.slice()
  next.splice(pos, 0, { ...item, isNew: false })
  return next
}

import { createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from 'ts-fsrs'
import { DAY_MS } from './core'
import type { CardRec, LogRec } from './types'

export type Rating = 1 | 2 | 3 | 4
export const RATINGS: Rating[] = [1, 2, 3, 4]

const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    maximum_interval: 365,
    enable_fuzz: true,
    // bez kroków minutowych (1 min / 10 min): powtórki w ciągu dnia robi lekcja, FSRS planuje od następnego dnia
    enable_short_term: false,
  }),
)

export function toCard(r: CardRec): Card {
  return {
    due: new Date(r.due),
    stability: r.stability,
    difficulty: r.difficulty,
    scheduled_days: r.scheduled_days,
    learning_steps: r.learning_steps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state,
    last_review: r.last_review ? new Date(r.last_review) : undefined,
  }
}

export function fromCard(c: Card): CardRec {
  const rec: CardRec = {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as CardRec['state'],
  }
  if (c.last_review) rec.last_review = c.last_review.getTime()
  return rec
}

export function emptyCard(now: number): CardRec {
  return fromCard(createEmptyCard(new Date(now)))
}

/** Ocena karty. `dueBy` przycina termin (np. nowe słowo wraca najpóźniej następnego dnia). */
export function review(
  key: string,
  rec: CardRec | undefined,
  now: number,
  rating: Rating,
  opts: { dueBy?: number } = {},
): { rec: CardRec; log: LogRec } {
  const before = rec ?? emptyCard(now)
  const res = scheduler.next(toCard(before), new Date(now), rating as Grade)
  const next = fromCard(res.card)
  if (opts.dueBy !== undefined && next.due > opts.dueBy) next.due = opts.dueBy
  return {
    rec: next,
    log: { t: now, k: key, r: rating, s: before.state, i: Math.round(((next.due - now) / DAY_MS) * 1000) / 1000 },
  }
}

/** Za ile ms karta wróci przy każdej ocenie: podpisy pod przyciskami. */
export function preview(rec: CardRec | undefined, now: number): Record<Rating, number> {
  const p = scheduler.repeat(toCard(rec ?? emptyCard(now)), new Date(now))
  const out = {} as Record<Rating, number>
  for (const r of RATINGS) out[r] = p[r as Grade].card.due.getTime() - now
  return out
}

/**
 * Słowo oznaczone w przeglądzie jako „znam”: od razu w stanie powtórki,
 * z terminem rozłożonym losowo na 4–45 dni, żeby setki znanych słów nie wróciły jednego dnia.
 */
export function knownCard(now: number, rnd: () => number = Math.random): CardRec {
  const days = Math.round(4 + Math.pow(rnd(), 1.3) * 41)
  return {
    due: now + days * DAY_MS,
    stability: days,
    difficulty: 4.5,
    scheduled_days: days,
    learning_steps: 0,
    reps: 1,
    lapses: 0,
    state: 2,
    last_review: now,
  }
}

/** Słowo „utrwalone”: w powtórkach z odstępem co najmniej 21 dni. */
export function isMastered(rec: CardRec | undefined): boolean {
  return !!rec && rec.state === 2 && rec.scheduled_days >= 21
}

export function intervalLabel(ms: number): string {
  const min = ms / 60_000
  if (min < 1) return '<1 min'
  if (min < 60) return `${Math.round(min)} min`
  const h = min / 60
  if (h < 24) return `${Math.round(h)} godz.`
  const d = h / 24
  if (d < 31) return `${Math.round(d)} d`
  const mo = d / 30.4
  if (mo < 12) return `${Math.round(mo)} mies.`
  return `${Math.round((d / 365) * 10) / 10} r.`
}

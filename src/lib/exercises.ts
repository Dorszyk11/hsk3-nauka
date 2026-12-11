import { sample, shuffle, type Rng } from './random'
import type { CardRec, Example, MatchItem, Passage, Seg, Word } from './types'

export type Pool = 'seen' | 'hsk3' | 'all'

const PUNCT = /^[，。？！、：；“”‘’（）《》…,.?!:;'"()\s]+$/

export function isPunct(tok: string): boolean {
  return PUNCT.test(tok)
}

/** Słowa do ćwiczeń: poznane (z kartą), HSK 3 albo wszystkie. Tylko te z przykładem. */
export function wordPool(words: Word[], cards: Record<string, CardRec>, pool: Pool, min = 12): Word[] {
  const withEx = words.filter((w) => w.ex && w.ex.t.filter((t) => t === w.h).length === 1)
  if (pool === 'all') return withEx
  if (pool === 'seen') {
    const seen = withEx.filter((w) => cards[String(w.id)])
    if (seen.length >= min) return seen
  }
  return withEx.filter((w) => w.l === 3)
}

/** Dzieli przykład na część przed i po słowie docelowym. */
export function splitAt(ex: Example, target: string): { before: Seg; after: Seg } {
  const i = ex.t.indexOf(target)
  return {
    before: { t: ex.t.slice(0, i), py: ex.py.slice(0, i) },
    after: { t: ex.t.slice(i + 1), py: ex.py.slice(i + 1) },
  }
}

export function toneless(p: string): string {
  return p
    .replace(/[\u01D6\u01D8\u01DA\u01DC\u00FC\u00DC]/g, 'v')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
}

/* ---------- Czytanie 2: wybór słowa do luki ---------- */

export interface GapItem {
  word: Word
  before: Seg
  after: Seg
}
export interface GapRound {
  items: GapItem[]
  options: Word[]
}

export function gapRound(pool: Word[], all: Word[], rnd: Rng, n = 5): GapRound {
  const chosen: Word[] = []
  const hanzi = new Set<string>()
  for (const w of shuffle(pool, rnd)) {
    if (chosen.length >= n) break
    if (hanzi.has(w.h)) continue
    // słowo-odpowiedź nie może występować w innych zdaniach tej rundy (i odwrotnie)
    const clash = chosen.some((c) => c.ex!.t.includes(w.h) || w.ex!.t.includes(c.h))
    if (clash) continue
    chosen.push(w)
    hanzi.add(w.h)
  }
  const extraPool = all.filter(
    (w) => !hanzi.has(w.h) && w.l >= 2 && !chosen.some((c) => c.ex!.t.includes(w.h)) && w.h.length <= 3,
  )
  const extra = sample(extraPool, 1, rnd)
  return {
    items: chosen.map((w) => ({ word: w, ...splitAt(w.ex!, w.h) })),
    options: shuffle([...chosen, ...extra], rnd),
  }
}

/* ---------- Czytanie 1: dopasowanie zdań ---------- */

export interface MatchRound {
  items: MatchItem[]
  /** Opcje A–F: indeks elementu, do którego pasuje (-1 = dodatkowa). */
  options: { seg: Seg; idx: number; pl: string; en: string }[]
}

export function matchRound(all: MatchItem[], rnd: Rng, n = 5): MatchRound {
  const picked = sample(all, n + 1, rnd)
  const items = picked.slice(0, n)
  const options = shuffle(
    picked.map((m, i) => ({ seg: m.b, idx: i < n ? i : -1, pl: m.pl.b, en: m.en.b })),
    rnd,
  )
  return { items, options }
}

/* ---------- Czytanie 3: krótkie teksty ---------- */

export function passageSet(all: Passage[], rnd: Rng, questions: number): Passage[] {
  const out: Passage[] = []
  let q = 0
  for (const p of shuffle(all, rnd)) {
    if (q >= questions) break
    if (q + p.qs.length > questions) continue
    out.push(p)
    q += p.qs.length
  }
  return out
}

/* ---------- Pisanie 1: znak z pinyinu ---------- */

export interface PinyinItem {
  word: Word
  before: Seg
  after: Seg
  options: Word[]
}

/** Podobieństwo dwóch słów: ten sam pinyin, wspólne znaki, ten sam poziom. */
export function similarity(a: Word, b: Word): number {
  const sa = toneless(a.p)
  const sb = toneless(b.p)
  let s = 0
  if (sa === sb) s += 5
  else if (sa.slice(0, 2) === sb.slice(0, 2)) s += 2
  for (const ch of a.h) if (b.h.includes(ch)) s += 3
  if (a.l === b.l) s += 1
  return s
}

export function pinyinItems(pool: Word[], all: Word[], rnd: Rng, n = 5): PinyinItem[] {
  const short = pool.filter((w) => w.h.length <= 2)
  const picked: Word[] = []
  for (const w of shuffle(short.length >= n ? short : pool, rnd)) {
    if (picked.length >= n) break
    if (picked.some((p) => p.h === w.h)) continue
    picked.push(w)
  }
  return picked.map((w) => {
    const cands = all
      .filter((o) => o.h !== w.h && o.h.length === w.h.length && toneless(o.p) !== '' && !w.ex!.t.includes(o.h))
      .map((o) => ({ o, s: similarity(w, o) + rnd() * 2 }))
      .sort((a, b) => b.s - a.s)
    const distract: Word[] = []
    for (const c of cands) {
      if (distract.length >= 3) break
      if (distract.some((d) => d.h === c.o.h)) continue
      distract.push(c.o)
    }
    return { word: w, ...splitAt(w.ex!, w.h), options: shuffle([w, ...distract], rnd) }
  })
}

/* ---------- Pisanie 2: zdanie z podanym słowem ---------- */

export function sentenceItems(pool: Word[], rnd: Rng, n = 5): Word[] {
  return sample(
    pool.filter((w) => w.ex),
    n,
    rnd,
  )
}

/* ---------- Szyk zdania ---------- */

export interface OrderItem {
  ex: Example
  /** Kafelki do ułożenia (bez kończącej interpunkcji). */
  tiles: { tok: string; py: string; id: number }[]
  end: string
  answer: string
}

export function orderItem(ex: Example, rnd: Rng): OrderItem {
  let toks = ex.t.map((tok, i) => ({ tok, py: ex.py[i] ?? '', id: i }))
  let end = ''
  if (toks.length && isPunct(toks[toks.length - 1].tok)) {
    end = toks[toks.length - 1].tok
    toks = toks.slice(0, -1)
  }
  const answer = toks.map((x) => x.tok).join('')
  let tiles = shuffle(toks, rnd)
  for (let tries = 0; tries < 8 && tiles.map((x) => x.tok).join('') === answer && toks.length > 1; tries++) {
    tiles = shuffle(toks, rnd)
  }
  return { ex, tiles, end, answer }
}

export function orderable(ex: Example): boolean {
  const words = ex.t.filter((t) => !isPunct(t))
  return words.length >= 4 && words.length <= 10
}

export function orderItems(examples: Example[], rnd: Rng, n = 5): OrderItem[] {
  return sample(examples.filter(orderable), n, rnd).map((ex) => orderItem(ex, rnd))
}

export function checkOrder(item: OrderItem, picked: string[]): boolean {
  return picked.join('') === item.answer
}

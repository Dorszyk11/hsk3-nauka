// Nauka nowego słowa w krokach (poznanie → wybór z 4 → kafelki albo wpisanie) i sprawdzanie odpowiedzi.
// Bez DOM: używa tego ekran nauki i testy.
import { similarity } from './exercises'
import { shuffle, type Rng } from './random'
import type { Lang, Word } from './types'

export type Step = 'intro' | 'choice' | 'build' | 'review'

/** O ile pozycji dalej wraca następny krok tego samego słowa. */
export const STEP_GAP = 3

function meaningParts(s: string): string[] {
  return s
    .split(/[;,]/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
}

/** Znaczenie jako zbiór części, niezależnie od kolejności: „shop; store” = „store; shop”. */
export function meaningKey(s: string): string {
  return [...new Set(meaningParts(s))].sort().join('|')
}

export function sameMeaning(a: Word, b: Word, lang: Lang): boolean {
  return meaningKey(a[lang]) === meaningKey(b[lang])
}

/** Wspólna część znaczenia, bez dopisków w nawiasach: „śpiewać” i „śpiewać (piosenkę)” się pokrywają. */
function overlaps(a: string, b: string): boolean {
  const bare = (s: string) => meaningParts(s.replace(/\([^)]*\)/g, ''))
  const pa = new Set(bare(a))
  return bare(b).some((x) => pa.has(x))
}

/** Ten sam znak ma w liście kilka haseł (np. 得 dé / de / děi): rozróżnia je tylko pinyin. */
export function hasHomograph(w: Word, all: Word[]): boolean {
  return all.some((x) => x.h === w.h && x.id !== w.id)
}

function bySimilarity(w: Word, all: Word[], rnd: Rng): Word[] {
  return all
    .filter((x) => x.id !== w.id)
    .map((x) => ({ x, s: similarity(w, x) + rnd() * 2 }))
    .sort((a, b) => b.s - a.s)
    .map((c) => c.x)
}

/** Krok 2: znaczenie słowa i 3 zmyłki z podobnych słów. Zmyłka nie dzieli z odpowiedzią żadnej części znaczenia. */
export function choiceOptions(w: Word, all: Word[], lang: Lang, rnd: Rng): Word[] {
  const banned = all.filter((x) => x.h === w.h).map((x) => x[lang])
  const keys = new Set([meaningKey(w[lang])])
  const out: Word[] = [w]
  for (const x of bySimilarity(w, all, rnd)) {
    if (out.length >= 4) break
    if (x.h === w.h || banned.some((b) => overlaps(b, x[lang]))) continue
    const k = meaningKey(x[lang])
    if (keys.has(k)) continue
    keys.add(k)
    out.push(x)
  }
  return shuffle(out, rnd)
}

export interface Tile {
  id: number
  ch: string
}

/** Krok 3: znaki słowa (z powtórzeniami, np. 妈妈) i znaki-zmyłki z podobnych słów, razem max(6, długość + 4). */
export function tileSet(w: Word, all: Word[], rnd: Rng): Tile[] {
  const chars = [...w.h]
  const need = Math.max(6, chars.length + 4) - chars.length
  const extra: string[] = []
  const take = (c: string) => {
    if (extra.length < need && !chars.includes(c) && !extra.includes(c)) extra.push(c)
  }
  for (const x of bySimilarity(w, all, rnd)) {
    if (extra.length >= need) break
    for (const c of x.h) take(c)
  }
  for (const x of shuffle(all, rnd)) {
    if (extra.length >= need) break
    for (const c of x.h) take(c)
  }
  return shuffle([...chars, ...extra], rnd).map((ch, id) => ({ id, ch }))
}

/** Bez odstępów i interpunkcji (także chińskiej). */
export function normalizeTyped(s: string): string {
  return s.replace(/[\s\p{P}\p{S}]/gu, '')
}

function forms(w: Word): string[] {
  const out = [w.h]
  if ([...w.h].length >= 3 && w.h.endsWith('儿')) out.push(w.h.slice(0, -1))
  return out
}

/**
 * Wpisana albo ułożona odpowiedź. Przechodzi też wersja bez końcowego 儿 (一点儿 → 一点)
 * i inne słowo z listy o tym samym znaczeniu (汉语 / 中文): wtedy `via` mówi, które.
 */
export function checkAnswer(input: string, w: Word, all: Word[], lang: Lang): { ok: boolean; via?: Word } {
  const s = normalizeTyped(input)
  if (!s) return { ok: false }
  if (forms(w).includes(s)) return { ok: true }
  const via = all.find((x) => x.id !== w.id && x.h !== w.h && sameMeaning(x, w, lang) && forms(x).includes(s))
  return via ? { ok: true, via } : { ok: false }
}

/** Ocena FSRS przy zaliczeniu nowego słowa: bez pomyłek i podpowiedzi „Dobrze”, inaczej „Trudne”. */
export function gradeRating(miss: number, hinted: boolean): 2 | 3 {
  return miss === 0 && !hinted ? 3 : 2
}

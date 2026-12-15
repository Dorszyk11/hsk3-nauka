// Zadania jak w Duolingo / HelloChinese: wybierz pinyin, uzupełnij zdanie, ułóż zdanie, co znaczy to zdanie,
// dopasuj pary. Bez DOM: generatory odpowiedzi, wybór zadania dla powtórki i zadania utrwalające na koniec lekcji.
import { isPunct, orderable } from './exercises'
import { meaningKey } from './learn'
import { shuffle, type Rng } from './random'
import type { QItem, Step, Word } from './types'

/** Znaki tonów w rozkładzie NFD: 1 ā, 2 á, 3 ǎ, 4 à. */
const MARKS = ['̄', '́', '̌', '̀']

/**
 * Inne zapisy pinyinu różniące się tylko tonami (bez poprawnego): najpierw zmiana jednej sylaby, potem więcej.
 * Sylaby bez znaku tonu (ton lekki) zostają bez zmian.
 */
export function toneVariants(p: string): string[] {
  const d = [...p.normalize('NFD')]
  const pos = d.map((c, i) => (MARKS.includes(c) ? i : -1)).filter((i) => i >= 0)
  if (!pos.length) return []
  const out: { p: string; n: number }[] = []
  const walk = (k: number, cur: string[], changed: number) => {
    if (k === pos.length) {
      if (changed) out.push({ p: cur.join('').normalize('NFC'), n: changed })
      return
    }
    for (const m of MARKS) {
      const next = cur.slice()
      next[pos[k]] = m
      walk(k + 1, next, changed + (m === d[pos[k]] ? 0 : 1))
    }
  }
  walk(0, d, 0)
  const seen = new Set<string>([p.normalize('NFC')])
  return out
    .sort((a, b) => a.n - b.n)
    .map((x) => x.p)
    .filter((x) => (seen.has(x) ? false : (seen.add(x), true)))
}

/**
 * Wybierz pinyin: poprawny i 3 zapisy z innymi tonami (żaden nie jest wymową innego hasła z tym znakiem).
 * Bez zadania (null), gdy zapis jest niejednoznaczny: 一 i 不 zmieniają ton zależnie od sąsiada (yìdiǎnr, ale yī),
 * a hasło z dwiema wymowami (谁 shéi/shuí) nie ma jednej poprawnej.
 */
export function pinyinOptions(w: Word, all: Word[], rnd: Rng): string[] | null {
  if (/[一不]/.test(w.h) || w.p.includes('/')) return null
  const banned = new Set(all.filter((x) => x.h === w.h && x.id !== w.id).map((x) => x.p.normalize('NFC')))
  const vs = toneVariants(w.p).filter((v) => !banned.has(v))
  if (vs.length < 3) return null
  const marks = [...w.p.normalize('NFD')].filter((c) => MARKS.includes(c)).length
  const near = shuffle(vs.slice(0, 3 * marks), rnd)
  const picked = [...near, ...shuffle(vs.slice(3 * marks), rnd)].slice(0, 3)
  return shuffle([w.p, ...picked], rnd)
}

export interface Ctx {
  words: Word[]
  byH: Map<string, Word>
  /** Słowo ma kartę (było już uczone). */
  known: (id: number) => boolean
}

export function makeCtx(words: Word[], known: (id: number) => boolean): Ctx {
  const byH = new Map<string, Word>()
  for (const w of words) if (!byH.has(w.h) || w.l < byH.get(w.h)!.l) byH.set(w.h, w)
  return { words, byH, known }
}

/** Zdanie słowa da się zrozumieć: każdy wyraz to słowo docelowe, słowo poznane albo słowo z HSK 1–2. */
export function understandable(w: Word, ctx: Ctx): boolean {
  if (!w.ex) return false
  return w.ex.t.every((t) => {
    if (t === w.h || isPunct(t)) return true
    const x = ctx.byH.get(t)
    return !!x && (x.l <= 2 || ctx.known(x.id))
  })
}

/** Ułóż zdanie: zrozumiałe zdanie z 4–10 wyrazów. */
export function canOrder(w: Word, ctx: Ctx): boolean {
  return understandable(w, ctx) && orderable(w.ex!)
}

/** Uzupełnij zdanie: słowo występuje w zdaniu dokładnie raz. */
export function canGap(w: Word, ctx: Ctx): boolean {
  return understandable(w, ctx) && w.ex!.t.filter((t) => t === w.h).length === 1
}

/** Uzupełnij zdanie: słowo i 3 zmyłki (inne znaki i znaczenie, nie z tego zdania), najchętniej tej samej długości. */
export function gapChoices(w: Word, pool: Word[], rnd: Rng): Word[] {
  const inSentence = new Set(w.ex?.t ?? [])
  const keys = new Set([meaningKey(w.pl)])
  const hs = new Set([w.h])
  const len = [...w.h].length
  const cands = shuffle(pool, rnd)
    .filter((x) => !inSentence.has(x.h))
    .sort((a, b) => Math.abs([...a.h].length - len) - Math.abs([...b.h].length - len))
  const out = [w]
  for (const x of cands) {
    if (out.length >= 4) break
    const k = meaningKey(x.pl)
    if (hs.has(x.h) || keys.has(k)) continue
    hs.add(x.h)
    keys.add(k)
    out.push(x)
  }
  return shuffle(out, rnd)
}

/** Co znaczy to zdanie: tłumaczenie zdania słowa i 2 tłumaczenia innych zdań o podobnej długości. */
export function meaningChoices(w: Word, pool: Word[], rnd: Rng): Word[] {
  const n = w.ex?.t.length ?? 0
  const pls = new Set([w.ex?.pl])
  const ens = new Set([w.ex?.en])
  const cands = shuffle(pool, rnd)
    .filter((x) => x.ex && x.id !== w.id)
    .sort((a, b) => Math.abs(a.ex!.t.length - n) - Math.abs(b.ex!.t.length - n))
  const out = [w]
  for (const x of cands) {
    if (out.length >= 3) break
    if (pls.has(x.ex!.pl) || ens.has(x.ex!.en)) continue
    pls.add(x.ex!.pl)
    ens.add(x.ex!.en)
    out.push(x)
  }
  return shuffle(out, rnd)
}

/** Dopasuj pary: `n` słów o różnych znakach i znaczeniach, z krótkim opisem; za mało słów → pusta lista. */
export function pairsPick(pool: Word[], rnd: Rng, n = 5): number[] {
  const out: Word[] = []
  const hs = new Set<string>()
  const keys = new Set<string>()
  const short = pool.filter((w) => w.pl.length <= 40 && w.en.length <= 40)
  for (const w of [...shuffle(short, rnd), ...shuffle(pool.filter((w) => !short.includes(w)), rnd)]) {
    if (out.length >= n) break
    const k = [meaningKey(w.pl), meaningKey(w.en)]
    if (hs.has(w.h) || keys.has(k[0]) || keys.has(k[1])) continue
    hs.add(w.h)
    keys.add(k[0])
    keys.add(k[1])
    out.push(w)
  }
  return out.length === n ? out.map((w) => w.id) : []
}

function canPinyin(w: Word, ctx: Ctx): boolean {
  const banned = new Set(ctx.words.filter((x) => x.h === w.h && x.id !== w.id).map((x) => x.p.normalize('NFC')))
  return toneVariants(w.p).filter((v) => !banned.has(v)).length >= 3
}

/**
 * Powtórka jako różne zadania (losowo z dostępnych): świeże słowo (wybór z 4) albo wybierz pinyin; młode (kafelki)
 * albo uzupełnij zdanie; dojrzałe (fiszka) albo ułóż zdanie, albo co znaczy to zdanie.
 * Bez zmian: nowe słowo, karta w drugą stronę, tryb geniusz (wpisywanie).
 */
export function varyStep(q: QItem, w: Word, ctx: Ctx, rnd: Rng, genius = false): Step {
  if (genius || q.isNew || q.practice || q.dir === 'p') return q.step
  const opts: Step[] = [q.step]
  if (q.step === 'choice' && canPinyin(w, ctx)) opts.push('pinyin')
  if (q.step === 'build' && canGap(w, ctx)) opts.push('gap')
  if (q.step === 'review') {
    if (canOrder(w, ctx)) opts.push('order')
    if (understandable(w, ctx)) opts.push('meaning')
  }
  return opts[Math.floor(rnd() * opts.length)]
}

/**
 * Zadania utrwalające na koniec lekcji ze słowami z wcześniej (`pool` w kolejności pierwszeństwa: ten sam temat,
 * ostatnio powtarzane): najpierw dopasuj pary (gdy jest 5 słów), potem ułóż zdanie, dalej na zmianę co znaczy
 * to zdanie, uzupełnij zdanie, wybierz pinyin. Słowo nie powtarza się w zadaniach. Może dać mniej niż `count`.
 */
export function practiceItems(pool: Word[], ctx: Ctx, count: number, rnd: Rng): QItem[] {
  const out: QItem[] = []
  const used = new Set<number>()
  const mk = (step: Step, w: Word, ids?: number[]): QItem => ({
    key: `x${out.length}:${w.id}`,
    wordId: w.id,
    dir: 'r',
    isNew: false,
    step,
    miss: 0,
    practice: true,
    ...(ids ? { ids } : {}),
  })
  if (count <= 0) return out
  const pairs = pairsPick(pool.slice(0, 12), rnd)
  if (pairs.length) {
    out.push(mk('pairs', pool.find((w) => w.id === pairs[0])!, pairs))
    pairs.forEach((id) => used.add(id))
  }
  const can: Record<string, (w: Word) => boolean> = {
    order: (w) => canOrder(w, ctx),
    meaning: (w) => understandable(w, ctx),
    gap: (w) => canGap(w, ctx),
    pinyin: (w) => canPinyin(w, ctx),
  }
  const cycle: Step[] = ['order', 'meaning', 'gap', 'pinyin']
  for (let c = 0, miss = 0; out.length < count && miss < cycle.length; c++) {
    const step = cycle[c % cycle.length]
    const w = pool.find((x) => !used.has(x.id) && can[step](x))
    if (!w) {
      miss++
      continue
    }
    miss = 0
    used.add(w.id)
    out.push(mk(step, w))
  }
  return out
}

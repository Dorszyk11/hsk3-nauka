import { describe, expect, it } from 'vitest'
import { canGap, canOrder, gapChoices, makeCtx, meaningChoices, pairsPick, pinyinOptions, practiceItems, toneVariants, understandable, varyStep } from '../../src/lib/drills'
import { WORDS } from '../../src/lib/data'
import { meaningKey } from '../../src/lib/learn'
import { seeded } from '../../src/lib/random'
import type { QItem, Word } from '../../src/lib/types'

const byH = (h: string) => WORDS.find((w) => w.h === h)!
const none = makeCtx(WORDS, () => false)
const item = (w: Word, step: QItem['step'], extra: Partial<QItem> = {}): QItem => ({ key: String(w.id), wordId: w.id, dir: 'r', isNew: false, step, miss: 0, ...extra })

describe('wybierz pinyin', () => {
  it('warianty różnią się tylko tonami, najpierw zmiana jednej sylaby', () => {
    expect(toneVariants('dān').sort()).toEqual(['dán', 'dàn', 'dǎn'].sort())
    const v = toneVariants('lǚxíng')
    expect(v.length).toBe(15)
    expect(v.slice(0, 6)).toEqual(expect.arrayContaining(['lǖxíng', 'lǘxíng', 'lǜxíng', 'lǚxīng', 'lǚxǐng', 'lǚxìng']))
    expect(v).not.toContain('lǚxíng')
    expect(toneVariants('de')).toEqual([])
  })
  it('4 różne opcje z poprawną; nigdy wymowa innego hasła z tym samym znakiem', () => {
    let ok = 0
    for (const w of WORDS) {
      const o = pinyinOptions(w, WORDS, seeded(w.id))
      if (!o) continue
      ok++
      expect(new Set(o).size).toBe(4)
      expect(o).toContain(w.p)
      const others = WORDS.filter((x) => x.h === w.h && x.id !== w.id).map((x) => x.p)
      for (const p of others) if (p !== w.p) expect(o).not.toContain(p)
    }
    expect(ok).toBeGreaterThan(WORDS.length * 0.9)
    expect(pinyinOptions(byH('的'), WORDS, seeded(1))).toBeNull()
  })
})

describe('wybierz pinyin: bez zadania, gdy zapis jest niejednoznaczny', () => {
  it('słowa z 一 / 不 (zmiana tonu) i hasła z dwiema wymowami dostają inne zadanie', () => {
    const by = (h: string) => WORDS.find((w) => w.h === h)!
    for (const h of ['一点儿', '不客气', '一起', '谁', '一', '不']) expect(pinyinOptions(by(h), WORDS, seeded(1)), h).toBeNull()
    expect(pinyinOptions(by('茶'), WORDS, seeded(1))).not.toBeNull()
  })
})

describe('zdania', () => {
  it('zdanie zrozumiałe: każde słowo to cel, słowo poznane albo HSK 1–2', () => {
    const w = WORDS.find((x) => x.l === 3 && x.ex && !understandable(x, none))!
    expect(w).toBeTruthy()
    const unknown = w.ex!.t.map((t) => WORDS.find((x) => x.h === t)).filter((x): x is Word => !!x && x.l === 3 && x.id !== w.id)
    const ctx = makeCtx(WORDS, (id) => unknown.some((u) => u.id === id))
    expect(understandable(w, ctx)).toBe(unknown.length > 0)
    expect(WORDS.filter((x) => canOrder(x, none)).length).toBeGreaterThan(300)
  })
  it('uzupełnij zdanie: 4 różne słowa, zmyłki nie występują w zdaniu', () => {
    const ws = WORDS.filter((x) => canGap(x, none)).slice(0, 80)
    for (const w of ws) {
      const o = gapChoices(w, WORDS, seeded(w.id))
      expect(o.length).toBe(4)
      expect(new Set(o.map((x) => x.h)).size).toBe(4)
      expect(o.map((x) => x.id)).toContain(w.id)
      for (const x of o) if (x.id !== w.id) expect(w.ex!.t).not.toContain(x.h)
    }
  })
  it('co znaczy to zdanie: 3 różne tłumaczenia, w tym właściwe', () => {
    const ws = WORDS.filter((x) => understandable(x, none)).slice(0, 80)
    for (const w of ws) {
      const o = meaningChoices(w, WORDS, seeded(w.id))
      expect(o.length).toBe(3)
      expect(new Set(o.map((x) => x.ex!.pl)).size).toBe(3)
      expect(new Set(o.map((x) => x.ex!.en)).size).toBe(3)
      expect(o.map((x) => x.id)).toContain(w.id)
    }
  })
})

describe('dopasuj pary', () => {
  it('5 słów o różnych znakach i znaczeniach; za mało słów → nic', () => {
    const ids = pairsPick(WORDS.slice(0, 40), seeded(3))
    expect(ids.length).toBe(5)
    const ws = ids.map((id) => WORDS.find((w) => w.id === id)!)
    expect(new Set(ws.map((w) => w.h)).size).toBe(5)
    expect(new Set(ws.map((w) => meaningKey(w.pl))).size).toBe(5)
    expect(pairsPick(WORDS.slice(0, 3), seeded(3))).toEqual([])
  })
})

describe('powtórka jako różne zadania', () => {
  const steps = (q: QItem, w: Word, genius = false) => new Set(Array.from({ length: 40 }, (_, i) => varyStep(q, w, none, seeded(i), genius)))
  it('dojrzałe słowo: fiszka, ułóż zdanie albo co znaczy to zdanie', () => {
    const w = WORDS.find((x) => canOrder(x, none))!
    expect(steps(item(w, 'review'), w)).toEqual(new Set(['review', 'order', 'meaning']))
  })
  it('świeże: wybór z 4 albo pinyin; młode: kafelki albo uzupełnij zdanie', () => {
    const w = WORDS.find((x) => canGap(x, none) && pinyinOptions(x, WORDS, seeded(1)))!
    expect(steps(item(w, 'choice'), w)).toEqual(new Set(['choice', 'pinyin']))
    expect(steps(item(w, 'build'), w)).toEqual(new Set(['build', 'gap']))
  })
  it('bez zmian: nowe słowo, karta w drugą stronę, tryb geniusz, słowo bez zdania', () => {
    const w = WORDS.find((x) => canOrder(x, none))!
    expect(steps(item(w, 'choice', { isNew: true }), w)).toEqual(new Set(['choice']))
    expect(steps(item(w, 'build', { dir: 'p', key: `${w.id}p` }), w)).toEqual(new Set(['build']))
    expect(steps(item(w, 'review'), w, true)).toEqual(new Set(['review']))
    const bare = { ...w, ex: undefined }
    expect(steps(item(bare, 'review'), bare)).toEqual(new Set(['review']))
  })
})

describe('zadania utrwalające', () => {
  const pool = WORDS.filter((w) => w.l <= 2).slice(0, 30)
  it('najpierw pary, potem ułóż zdanie; klucze nie kolidują z kartami', () => {
    const xs = practiceItems(pool, none, 2, seeded(5))
    expect(xs.map((x) => x.step)).toEqual(['pairs', 'order'])
    expect(xs[0].ids!.length).toBe(5)
    for (const x of xs) {
      expect(x.practice).toBe(true)
      expect(x.isNew).toBe(false)
      expect(x.key.startsWith('x')).toBe(true)
    }
  })
  it('krótsza lekcja: więcej zadań, różne klucze; mało słów: bez par; brak słów: nic', () => {
    const five = practiceItems(pool, none, 5, seeded(6))
    expect(five.length).toBe(5)
    expect(new Set(five.map((x) => x.key)).size).toBe(5)
    expect(new Set(five.map((x) => x.step)).size).toBeGreaterThan(2)
    const small = practiceItems(pool.slice(0, 3), none, 2, seeded(7))
    expect(small.length).toBeGreaterThan(0)
    expect(small.map((x) => x.step)).not.toContain('pairs')
    expect(practiceItems([], none, 2, seeded(8))).toEqual([])
  })
})

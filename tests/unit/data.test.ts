import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { EXAM, GRAMMAR, RADICALS, WORDS } from '../../src/lib/data'

const PUNCT = /^[，。？！、：；“”‘’（）《》…,.?!:;'"()\s—]+$/
const PY = /^[a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈŌÓǑÒ0-9·'’\-]*$/

describe('dane', () => {
  it('1013 słów: 300 HSK 1 + 200 HSK 2 + 500 HSK 3 z nowego sylabusa i 13 ze starego HSK 1–2', () => {
    expect(WORDS.length).toBe(1013)
    expect(WORDS.filter((w) => w.t !== 'S').map((w) => w.l)).toEqual([...Array(300).fill(1), ...Array(200).fill(2), ...Array(500).fill(3)])
    expect(WORDS.filter((w) => w.t === 'S').length).toBe(13)
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(1013)
  })
  it('każde słowo ma pinyin, PL, EN i zdanie z tym słowem', () => {
    for (const w of WORDS) {
      expect(w.p.length, `${w.id}`).toBeGreaterThan(0)
      expect(w.pl.trim().length, `${w.id} pl`).toBeGreaterThan(0)
      expect(w.en.trim().length, `${w.id} en`).toBeGreaterThan(0)
      expect(w.ex, `${w.id} ex`).toBeTruthy()
      expect(w.ex!.t, `${w.id} ${w.h}`).toContain(w.h)
      expect(w.ex!.py.length).toBe(w.ex!.t.length)
      expect(w.ex!.pl && w.ex!.en).toBeTruthy()
    }
  })
  it('pinyin jest przy każdym chińskim słowie i nie ma w nim znaków', () => {
    const segs = [
      ...WORDS.map((w) => w.ex!),
      ...GRAMMAR.flatMap((g) => [...g.examples, ...g.quiz]),
      ...EXAM.match.flatMap((m) => [m.a, m.b]),
      ...EXAM.passages.flatMap((p) => [p.zh, ...p.qs.flatMap((q) => [q.q, ...q.opts])]),
    ]
    for (const s of segs) {
      s.t.forEach((tok, i) => {
        if (PUNCT.test(tok) || !/\p{Script=Han}/u.test(tok)) return
        expect(s.py[i], `${s.t.join('')} / ${tok}`).toMatch(PY)
        expect(s.py[i].length, `${tok}`).toBeGreaterThan(0)
      })
    }
  })
  it('gramatyka, zadania i klucze mają komplet', () => {
    expect(GRAMMAR.length).toBe(32)
    for (const g of GRAMMAR) {
      expect(g.examples.length).toBe(3)
      expect(g.quiz.length).toBe(2)
      expect(g.pl.explain && g.en.explain).toBeTruthy()
    }
    expect(EXAM.match.length).toBe(90)
    expect(EXAM.passages.length).toBe(45)
    for (const p of EXAM.passages) for (const q of p.qs) expect(q.answer).toBeLessThan(q.opts.length)
    expect(RADICALS.length).toBe(20)
  })
  it('czcionka obejmuje każdy znak z danych', () => {
    const chars = readFileSync('data-src/chars.txt', 'utf8')
    const all = JSON.stringify([WORDS, GRAMMAR, EXAM, RADICALS])
    for (const c of new Set([...all].filter((c) => /\p{Script=Han}/u.test(c)))) expect(chars, c).toContain(c)
  })
})

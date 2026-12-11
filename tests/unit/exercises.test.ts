import { describe, expect, it } from 'vitest'
import { EXAM, GRAMMAR, WORDS } from '../../src/lib/data'
import { checkOrder, gapRound, matchRound, orderItems, passageSet, pinyinItems, toneless, wordPool } from '../../src/lib/exercises'
import { seeded } from '../../src/lib/random'

describe('generatory ćwiczeń (100 losowań każdy)', () => {
  const pool = wordPool(WORDS, {}, 'hsk3')
  it('pula „poznane” bez kart spada do HSK 3', () => {
    expect(wordPool(WORDS, {}, 'seen').length).toBe(pool.length)
    expect(pool.every((w) => w.l === 3)).toBe(true)
  })
  it('słowo do luki: 5 zdań, 6 różnych opcji, każda odpowiedź wśród opcji, odpowiedź nie powtarza się w innych zdaniach', () => {
    for (let s = 0; s < 100; s++) {
      const r = gapRound(pool, WORDS, seeded(s), 5)
      expect(r.items.length).toBe(5)
      expect(r.options.length).toBe(6)
      expect(new Set(r.options.map((o) => o.h)).size).toBe(6)
      for (const it of r.items) {
        expect(r.options.some((o) => o.id === it.word.id)).toBe(true)
        expect([...it.before.t, it.word.h, ...it.after.t].join('')).toBe(it.word.ex!.t.join(''))
        for (const o of r.options) if (o.id !== it.word.id) expect([...it.before.t, ...it.after.t]).not.toContain(o.h)
      }
    }
  })
  it('dopasowanie: 5 pytań, 6 opcji, dokładnie jedna pasuje do każdego', () => {
    for (let s = 0; s < 100; s++) {
      const r = matchRound(EXAM.match, seeded(s), 5)
      expect(r.options.length).toBe(6)
      r.items.forEach((_, i) => expect(r.options.filter((o) => o.idx === i).length).toBe(1))
      expect(r.options.filter((o) => o.idx === -1).length).toBe(1)
    }
  })
  it('znak z pinyinu: 4 różne opcje tej samej długości z poprawną', () => {
    for (let s = 0; s < 100; s++) {
      for (const it of pinyinItems(pool, WORDS, seeded(s), 5)) {
        expect(it.options.length).toBe(4)
        expect(new Set(it.options.map((o) => o.h)).size).toBe(4)
        expect(it.options.filter((o) => o.id === it.word.id).length).toBe(1)
        expect(it.options.every((o) => o.h.length === it.word.h.length)).toBe(true)
      }
    }
  })
  it('teksty: dokładnie tyle pytań, ile trzeba', () => {
    for (let s = 0; s < 50; s++) {
      expect(passageSet(EXAM.passages, seeded(s), 10).reduce((a, p) => a + p.qs.length, 0)).toBe(10)
    }
  })
  it('szyk: kafelki tworzą zdanie, ułożenie poprawne przechodzi', () => {
    const items = orderItems(GRAMMAR.flatMap((g) => g.quiz), seeded(3), 20)
    expect(items.length).toBe(20)
    for (const it of items) {
      const sorted = [...it.tiles].sort((a, b) => a.id - b.id).map((t) => t.tok)
      expect(checkOrder(it, sorted)).toBe(true)
      expect(sorted.join('') + it.end).toBe(it.ex.t.join(''))
    }
  })
  it('pinyin bez tonów', () => {
    expect(toneless('Běijīng')).toBe('beijing')
    expect(toneless('lǜ shī')).toBe('lvshi')
  })
})

import { describe, expect, it } from 'vitest'
import { WORDS } from '../../src/lib/data'
import { checkAnswer, choiceOptions, gradeRating, hasHomograph, meaningKey, sameMeaning, tileSet } from '../../src/lib/learn'
import { seeded } from '../../src/lib/random'
import type { Word } from '../../src/lib/types'

const all = (h: string): Word[] => WORDS.filter((w) => w.h === h)
const one = (h: string): Word => {
  const w = all(h)[0]
  if (!w) throw new Error(`brak ${h} w liście`)
  return w
}

describe('znaczenia', () => {
  it('kolejność części nie ma znaczenia', () => {
    expect(meaningKey('shop; store')).toBe(meaningKey('store;  Shop'))
    expect(sameMeaning(one('店'), one('商店'), 'en')).toBe(true)
    expect(sameMeaning(one('店'), one('商店'), 'pl')).toBe(true)
    expect(sameMeaning(one('冬天'), one('商店'), 'pl')).toBe(false)
  })
  it('hasła z tym samym znakiem', () => {
    expect(hasHomograph(one('得'), WORDS)).toBe(true)
    expect(hasHomograph(one('冬天'), WORDS)).toBe(false)
  })
})

describe('wybór z 4 (200 losowań)', () => {
  it('4 opcje z poprawną, różne znaczenia, bez tego samego znaku i znaczenia', () => {
    for (const lang of ['pl', 'en'] as const) {
      for (let s = 0; s < 200; s++) {
        const rnd = seeded(s)
        const w = WORDS[Math.floor(rnd() * WORDS.length)]
        const o = choiceOptions(w, WORDS, lang, rnd)
        expect(o.length).toBe(4)
        expect(o.filter((x) => x.id === w.id).length).toBe(1)
        expect(new Set(o.map((x) => meaningKey(x[lang]))).size).toBe(4)
        for (const x of o) {
          if (x.id === w.id) continue
          expect(x.h).not.toBe(w.h)
          expect(sameMeaning(x, w, lang)).toBe(false)
        }
      }
    }
  })
  it('bez prawie-synonimów różniących się tylko dopiskiem w nawiasie (唱 / 唱歌, 年 / 年级)', () => {
    const pairs: [string, string][] = [['唱', '唱歌'], ['见', '见面'], ['天', '白天'], ['年', '年级']]
    for (const [a, b] of pairs) {
      const wa = one(a)
      const wb = one(b)
      for (let s = 0; s < 100; s++) {
        expect(choiceOptions(wa, WORDS, 'pl', seeded(s)).map((x) => x.id)).not.toContain(wb.id)
        expect(choiceOptions(wb, WORDS, 'pl', seeded(s)).map((x) => x.id)).not.toContain(wa.id)
      }
    }
  })
  it('得: w opcjach nie ma znaczeń pozostałych haseł 得', () => {
    for (const w of all('得')) {
      const others = all('得').filter((x) => x.id !== w.id).map((x) => meaningKey(x.pl))
      for (let s = 0; s < 50; s++) {
        const o = choiceOptions(w, WORDS, 'pl', seeded(s))
        for (const x of o) expect(others).not.toContain(meaningKey(x.pl))
      }
    }
  })
})

describe('kafelki (200 losowań)', () => {
  it('liczba kafelków, wszystkie znaki słowa z krotnością, zmyłki różne i spoza słowa', () => {
    for (let s = 0; s < 200; s++) {
      const rnd = seeded(s)
      const w = s < 10 ? one('妈妈') : WORDS[Math.floor(rnd() * WORDS.length)]
      const t = tileSet(w, WORDS, rnd)
      const chars = [...w.h]
      expect(t.length).toBe(Math.max(6, chars.length + 4))
      expect(new Set(t.map((x) => x.id)).size).toBe(t.length)
      const rest = t.map((x) => x.ch)
      for (const c of chars) {
        const i = rest.indexOf(c)
        expect(i, `${w.h}: brak kafelka ${c}`).toBeGreaterThanOrEqual(0)
        rest.splice(i, 1)
      }
      expect(new Set(rest).size).toBe(rest.length)
      for (const c of rest) expect(chars).not.toContain(c)
    }
  })
  it('妈妈 ma dwa kafelki 妈', () => {
    expect(tileSet(one('妈妈'), WORDS, seeded(1)).filter((x) => x.ch === '妈').length).toBe(2)
  })
})

describe('sprawdzanie wpisanej odpowiedzi', () => {
  const hy = one('汉语')
  it('dokładnie, z odstępami i interpunkcją', () => {
    expect(checkAnswer('汉语', hy, WORDS, 'pl')).toEqual({ ok: true })
    expect(checkAnswer(' 汉 语。', hy, WORDS, 'pl').ok).toBe(true)
    expect(checkAnswer('hanyu', hy, WORDS, 'pl').ok).toBe(false)
    expect(checkAnswer('', hy, WORDS, 'pl').ok).toBe(false)
  })
  it('słowo o tym samym znaczeniu przechodzi i mówi, które to', () => {
    const r = checkAnswer('中文', hy, WORDS, 'pl')
    expect(r.ok).toBe(true)
    expect(r.via?.h).toBe('中文')
  })
  it('końcowe 儿 tylko przy słowach od 3 znaków', () => {
    expect(checkAnswer('一点', one('一点儿'), WORDS, 'pl').ok).toBe(true)
    expect(checkAnswer('这', one('这儿'), WORDS, 'pl').ok).toBe(false)
  })
})

describe('ocena po zaliczeniu', () => {
  it('bez pomyłek i podpowiedzi = Dobrze, inaczej Trudne', () => {
    expect(gradeRating(0, false)).toBe(3)
    expect(gradeRating(1, false)).toBe(2)
    expect(gradeRating(0, true)).toBe(2)
  })
})

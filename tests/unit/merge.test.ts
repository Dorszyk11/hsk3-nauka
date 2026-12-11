import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/lib/defaults'
import { hasContent, mergeLogs, mergeValue } from '../../src/lib/merge'
import type { CardRec } from '../../src/lib/types'

const card = (reps: number, due: number, last?: number): CardRec => ({
  due, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps, lapses: 0, state: 2, ...(last ? { last_review: last } : {}),
})

describe('łączenie postępu z dwóch urządzeń', () => {
  it('karty: suma, a przy tej samej karcie ta z większą liczbą powtórek', () => {
    const m = mergeValue('cards', { a: card(3, 10), b: card(1, 5) }, { b: card(2, 7), c: card(1, 1) })
    expect(Object.keys(m).sort()).toEqual(['a', 'b', 'c'])
    expect(m.b.reps).toBe(2)
    expect(m.a.reps).toBe(3)
  })
  it('karty: remis rozstrzyga późniejsza ostatnia powtórka', () => {
    expect(mergeValue('cards', { a: card(2, 10, 500) }, { a: card(2, 99, 400) }).a.last_review).toBe(500)
  })
  it('ustawienia: wygrywa telefon, na którym je zmieniono', () => {
    const m = mergeValue('settings', { ...DEFAULT_SETTINGS, lang: 'en' }, { ...DEFAULT_SETTINGS, examDate: '2027-03-01' })
    expect(m.lang).toBe('en')
  })
  it('nowe słowa dziennie: większa liczba z dnia', () => {
    expect(mergeValue('intro', { '2026-12-11': 5 }, { '2026-12-11': 8, '2026-12-10': 3 })).toEqual({ '2026-12-11': 8, '2026-12-10': 3 })
  })
  it('wyniki ćwiczeń i zgłoszenia bez duplikatów, po czasie', () => {
    const a = { t: 2, kind: 'gap', ok: 4, n: 5 }
    const b = { t: 1, kind: 'match', ok: 3, n: 5 }
    expect(mergeValue('exlog', [a], [b, a])).toEqual([b, a])
  })
  it('historia powtórek: suma bez duplikatów', () => {
    const l = (t: number, k: string) => ({ t, k, r: 3 as const, s: 2 as const, i: 1 })
    expect(mergeLogs([l(1, 'a'), l(3, 'b')], [l(2, 'c'), l(1, 'a')]).map((x) => x.t)).toEqual([1, 2, 3])
  })
  it('świeża instalacja nie nadpisuje chmury', () => {
    expect(hasContent('cards', {})).toBe(false)
    expect(hasContent('settings', DEFAULT_SETTINGS)).toBe(false)
    expect(hasContent('settings', { ...DEFAULT_SETTINGS, lang: 'en' })).toBe(true)
    expect(hasContent('exlog', [])).toBe(false)
    expect(hasContent('cards', { a: card(1, 1) })).toBe(true)
  })
})

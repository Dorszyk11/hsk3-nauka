import { describe, expect, it } from 'vitest'
import { newQueue, perDay, triageQueue } from '../../src/lib/plan'
import { buildQueue, requeue } from '../../src/lib/session'
import { DEFAULT_SETTINGS } from '../../src/lib/store'
import type { CardRec, Word } from '../../src/lib/types'

const w = (id: number, l: 1 | 2 | 3, t: Word['t']): Word => ({ id, h: `字${id}`, p: 'zi', pl: 'x', en: 'x', l, t })
const WORDS: Word[] = [w(1, 1, 'A'), w(2, 1, 'A'), w(3, 2, 'B'), w(501, 3, 'B'), w(502, 3, 'A'), w(503, 3, 'C'), w(504, 3, 'A')]
const card = (due: number): CardRec => ({ due, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 })

describe('kolejka nowych słów', () => {
  it('najpierw „ucz teraz”, potem zapomniane z HSK 1–2, potem HSK 3 grupami A→B→C', () => {
    const q = newQueue(WORDS, {}, { 2: 'u', 1: 'k' }, [503])
    expect(q).toEqual([503, 2, 502, 504, 501])
  })
  it('pomija słowa z kartą i nieprzejrzane HSK 1–2', () => {
    const q = newQueue(WORDS, { '502': card(0) }, {}, [])
    expect(q).toEqual([504, 501, 503])
  })
  it('przegląd HSK 1–2 pokazuje tylko nieprzejrzane bez karty', () => {
    expect(triageQueue(WORDS, { '3': card(0) }, { 1: 'k' }).map((x) => x.id)).toEqual([2])
  })
})

describe('tempo nauki', () => {
  it('bez daty egzaminu: ustawienie ręczne', () => {
    expect(perDay({ ...DEFAULT_SETTINGS, newPerDay: 12 }, 500, '2026-12-11')).toBe(12)
  })
  it('z datą: rozkłada resztę na dni przed buforem powtórek', () => {
    // 35 dni do egzaminu, 5 dni bufora → 30 dni na 450 słów = 15 dziennie
    expect(perDay({ ...DEFAULT_SETTINGS, examDate: '2027-01-15' }, 450, '2026-12-11')).toBe(15)
  })
  it('trzyma granice 5–60', () => {
    expect(perDay({ ...DEFAULT_SETTINGS, examDate: '2027-06-01' }, 20, '2026-12-11')).toBe(5)
    expect(perDay({ ...DEFAULT_SETTINGS, examDate: '2026-12-20' }, 900, '2026-12-11')).toBe(60)
  })
  it('ręczne ustawienie wygrywa z datą', () => {
    expect(perDay({ ...DEFAULT_SETTINGS, examDate: '2027-01-15', newMode: 'manual', newPerDay: 7 }, 450, '2026-12-11')).toBe(7)
  })
})

describe('sesja', () => {
  it('co trzy powtórki jedno nowe słowo, powtórki od najstarszych', () => {
    const cards = { '1': card(300), '2': card(100), '3': card(200), '4': card(50), '9': card(10_000) }
    const q = buildQueue(cards, [501, 502], 1000)
    expect(q.map((x) => x.key)).toEqual(['4', '2', '3', '501', '1', '502'])
    expect(q[3].isNew).toBe(true)
  })
  it('karta z krótkim terminem wraca w tej samej sesji', () => {
    const q = buildQueue({}, [1, 2, 3, 4, 5, 6, 7], 0)
    const again = requeue(q.slice(1), q[0], { ...card(60_000), state: 1 }, 0)
    expect(again.length).toBe(7)
    expect(again[3].key).toBe('1')
    const later = requeue(q.slice(1), q[0], card(86_400_000), 0)
    expect(later.length).toBe(6)
  })
})

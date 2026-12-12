import { describe, expect, it } from 'vitest'
import { DAY_MS } from '../../src/lib/core'
import { seeded } from '../../src/lib/random'
import type { CardRec } from '../../src/lib/types'
import { intervalLabel, isMastered, knownCard, preview, review } from '../../src/lib/srs'

const now = new Date('2026-12-11T10:00:00Z').getTime()

describe('FSRS', () => {
  it('bez kroków minutowych: każda ocena nowego słowa to co najmniej dzień', () => {
    const good = review('5', undefined, now, 3)
    expect(good.rec.state).toBe(2)
    expect(good.rec.due - now).toBeGreaterThanOrEqual(DAY_MS)
    expect(good.log).toMatchObject({ k: '5', r: 3, s: 0 })
    const p = preview(undefined, now)
    for (const r of [1, 2, 3, 4] as const) expect(p[r]).toBeGreaterThanOrEqual(DAY_MS)
  })
  it('stara karta w nauce (z kroków minutowych) po „Nie wiem” wraca jutro, nie za minutę', () => {
    const learning: CardRec = { due: now - 60_000, stability: 0.2, difficulty: 7, scheduled_days: 0, learning_steps: 1, reps: 5, lapses: 0, state: 1, last_review: now - 60_000 }
    expect(review('521', learning, now, 1).rec.due - now).toBeGreaterThanOrEqual(DAY_MS)
  })
  it('termin można przyciąć: nowe słowo wraca następnego dnia', () => {
    const cap = now + DAY_MS / 2
    const r = review('5', undefined, now, 3, { dueBy: cap })
    expect(r.rec.due).toBe(cap)
    expect(r.log.i).toBe(0.5)
    expect(review('5', undefined, now, 1, { dueBy: now + 10 * DAY_MS }).rec.due - now).toBe(DAY_MS)
  })
  it('podgląd odstępów rośnie z oceną', () => {
    const p = preview(undefined, now)
    expect(p[1]).toBeLessThan(p[2])
    expect(p[2]).toBeLessThan(p[3])
    expect(p[3]).toBeLessThan(p[4])
  })
  it('zapomniane słowo z powtórek wraca po 1–3 dniach i liczy zapomnienie', () => {
    const k = knownCard(now, seeded(1))
    const r = review('9', k, k.due, 1)
    expect(r.rec.lapses).toBe(1)
    expect(r.rec.due - k.due).toBeGreaterThanOrEqual(DAY_MS)
    expect(r.rec.due - k.due).toBeLessThanOrEqual(3 * DAY_MS)
  })
  it('„znam” z przeglądu rozkłada terminy na 4–45 dni', () => {
    const rnd = seeded(42)
    const days = Array.from({ length: 300 }, () => (knownCard(now, rnd).due - now) / DAY_MS)
    expect(Math.min(...days)).toBeGreaterThanOrEqual(4)
    expect(Math.max(...days)).toBeLessThanOrEqual(45)
    // żaden dzień nie zbiera więcej niż 10% słów
    const counts = new Map<number, number>()
    days.forEach((d) => counts.set(d, (counts.get(d) ?? 0) + 1))
    expect(Math.max(...counts.values())).toBeLessThan(30)
  })
  it('utrwalone = w powtórkach z odstępem 21+ dni', () => {
    expect(isMastered({ ...knownCard(now, () => 0.99), scheduled_days: 30 })).toBe(true)
    expect(isMastered({ ...knownCard(now, () => 0), scheduled_days: 4 })).toBe(false)
    expect(isMastered(undefined)).toBe(false)
  })
  it('podpisy odstępów', () => {
    expect(intervalLabel(60_000)).toBe('1 min')
    expect(intervalLabel(3 * 3_600_000)).toBe('3 godz.')
    expect(intervalLabel(5 * DAY_MS)).toBe('5 d')
    expect(intervalLabel(90 * DAY_MS)).toBe('3 mies.')
  })
})

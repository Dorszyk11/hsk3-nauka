import { describe, expect, it } from 'vitest'
import { DAY_MS } from '../../src/lib/core'
import { seeded } from '../../src/lib/random'
import { intervalLabel, isMastered, knownCard, preview, review } from '../../src/lib/srs'

const now = new Date('2026-12-11T10:00:00Z').getTime()

describe('FSRS', () => {
  it('nowe słowo „Dobrze” wraca za kilka minut, „Łatwe” od razu do powtórek', () => {
    const good = review('5', undefined, now, 3)
    expect(good.rec.state).toBe(1)
    expect(good.rec.due - now).toBeLessThanOrEqual(15 * 60_000)
    expect(good.log).toMatchObject({ k: '5', r: 3, s: 0 })
    const easy = review('5', undefined, now, 4)
    expect(easy.rec.state).toBe(2)
    expect(easy.rec.due - now).toBeGreaterThanOrEqual(DAY_MS)
  })
  it('podgląd odstępów rośnie z oceną', () => {
    const p = preview(undefined, now)
    expect(p[1]).toBeLessThan(p[2])
    expect(p[2]).toBeLessThan(p[3])
    expect(p[3]).toBeLessThan(p[4])
  })
  it('zapomniane słowo z powtórek wraca szybko i liczy zapomnienie', () => {
    const k = knownCard(now, seeded(1))
    const r = review('9', k, k.due, 1)
    expect(r.rec.lapses).toBe(1)
    expect(r.rec.due - k.due).toBeLessThan(DAY_MS)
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

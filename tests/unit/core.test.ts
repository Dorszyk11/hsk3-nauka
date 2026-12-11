import { describe, expect, it } from 'vitest'
import { addDays, dayKey, daysBetween, dueTodayCount, endOfStudyDay, newLeftToday, plural, reminderText, streakDays } from '../../src/lib/core'

const at = (s: string) => new Date(s).getTime()

describe('dzień nauki', () => {
  it('zaczyna się o 4:00, więc nauka po północy liczy się do poprzedniego dnia', () => {
    expect(dayKey(at('2026-12-11T03:59:00'))).toBe('2026-12-10')
    expect(dayKey(at('2026-12-11T04:00:00'))).toBe('2026-12-11')
    expect(dayKey(at('2026-12-11T23:30:00'))).toBe('2026-12-11')
  })
  it('koniec dnia to najbliższa 4:00', () => {
    expect(endOfStudyDay(at('2026-12-11T10:00:00'))).toBe(at('2026-12-12T04:00:00'))
    expect(endOfStudyDay(at('2026-12-11T02:00:00'))).toBe(at('2026-12-11T04:00:00'))
  })
  it('liczy dni i przesuwa daty przez koniec miesiąca i roku', () => {
    expect(daysBetween('2026-12-11', '2027-01-13')).toBe(33)
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('seria', () => {
  it('liczy od dziś albo od wczoraj, jeśli dziś jeszcze nic', () => {
    const days = new Set(['2026-12-08', '2026-12-09', '2026-12-10'])
    expect(streakDays(days, '2026-12-11')).toBe(3)
    expect(streakDays(new Set([...days, '2026-12-11']), '2026-12-11')).toBe(4)
    expect(streakDays(new Set(['2026-12-01']), '2026-12-11')).toBe(0)
  })
})

describe('liczniki', () => {
  it('liczy karty do końca dnia', () => {
    const now = at('2026-12-11T10:00:00')
    const c = (due: number) => ({ due, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 as const })
    expect(dueTodayCount({ a: c(now - 1000), b: c(at('2026-12-12T03:00:00')), d: c(at('2026-12-12T05:00:00')) }, now)).toBe(2)
  })
  it('nowe słowa na dziś z planu', () => {
    expect(newLeftToday({ day: '2026-12-11', perDay: 15, introduced: 4 }, '2026-12-11')).toBe(11)
    expect(newLeftToday({ day: '2026-12-10', perDay: 15, introduced: 15 }, '2026-12-11')).toBe(15)
    expect(newLeftToday(undefined, '2026-12-11')).toBe(0)
  })
  it('polska odmiana', () => {
    expect([1, 2, 5, 12, 22, 25].map((n) => plural(n, 'słowo', 'słowa', 'słów'))).toEqual(['słowo', 'słowa', 'słów', 'słów', 'słowa', 'słów'])
  })
  it('treść przypomnienia', () => {
    expect(reminderText(37, 12, 5).body).toBe('Na dziś: 37 powtórek i 12 nowych słów. Seria: 5 dni.')
    expect(reminderText(0, 0, 0).title).toContain('Wszystko')
  })
})

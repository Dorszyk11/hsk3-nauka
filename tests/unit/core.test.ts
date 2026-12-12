import { describe, expect, it } from 'vitest'
import {
  addDays,
  dayKey,
  daysBetween,
  dueTodayCount,
  endOfStudyDay,
  lessonMinutes,
  lessonPending,
  lessonsLeft,
  newLeftToday,
  nextLesson,
  plural,
  reminderText,
  streakDays,
} from '../../src/lib/core'
import type { QItem, SavedLesson } from '../../src/lib/types'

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
  it('treść przypomnienia: lekcje na dziś', () => {
    expect(reminderText(2, false, 5)).toEqual({ title: 'Czas na chiński 学习', body: 'Na dziś: 2 lekcje po ok. 3 minuty. Seria: 5 dni.' })
    expect(reminderText(1, false, 0).body).toBe('Na dziś: 1 lekcja, ok. 3 minuty.')
    expect(reminderText(5, false, 1).body).toBe('Na dziś: 5 lekcji po ok. 3 minuty.')
    expect(reminderText(1, true, 0).title).toBe('Dokończ lekcję 学习')
    expect(reminderText(0, false, 0).title).toContain('Cel na dziś')
    expect(reminderText(0, false, 4).body).toContain('Seria: 4 dni')
  })
})

const qi = (key: string, isNew: boolean, step: QItem['step'], rated?: boolean): QItem => ({
  key,
  wordId: parseInt(key),
  dir: 'r',
  isNew,
  step,
  miss: 0,
  ...(rated ? { rated } : {}),
})
const saved = (queue: QItem[], day = '2026-12-12'): SavedLesson => ({ day, queue, goal: 10, units: 2, stats: { reviews: 0, fresh: 0, ok: 0 }, learned: [] })

describe('lekcje dnia', () => {
  it('ile lekcji zostało: nowe słowa po 5 (każda z 8 powtórkami), nadwyżka powtórek po 15', () => {
    expect(lessonsLeft(10, 0, null)).toBe(2)
    expect(lessonsLeft(10, 20, null)).toBe(3)
    expect(lessonsLeft(3, 8, null)).toBe(1)
    expect(lessonsLeft(0, 31, null)).toBe(3)
    expect(lessonsLeft(0, 0, null)).toBe(0)
  })
  it('lekcja w toku liczy się raz, a jej słowa nie drugi raz', () => {
    expect(lessonsLeft(10, 3, { fresh: 5, reviews: 3 })).toBe(2)
    expect(lessonsLeft(5, 0, { fresh: 5, reviews: 0 })).toBe(1)
    // dodatkowa lekcja ponad plan: nowe słowa poza „zostało na dziś”
    expect(lessonsLeft(0, 0, { fresh: 5, reviews: 0 })).toBe(1)
  })
  it('lekcja w toku: różne słowa, bez powrotów już ocenionych, tylko z dziś', () => {
    const q = [qi('501', true, 'choice'), qi('501', true, 'build'), qi('502', true, 'intro'), qi('7', false, 'review'), qi('8', false, 'choice', true)]
    expect(lessonPending(saved(q), '2026-12-12')).toEqual({ fresh: 2, reviews: 1 })
    expect(lessonPending(saved(q), '2026-12-13')).toBeNull()
    expect(lessonPending(saved([]), '2026-12-12')).toBeNull()
    expect(lessonPending(null, '2026-12-12')).toBeNull()
  })
  it('następna lekcja i jej czas', () => {
    expect(nextLesson(8, 20)).toEqual({ fresh: 5, reviews: 8 })
    expect(nextLesson(0, 20)).toEqual({ fresh: 0, reviews: 15 })
    expect(nextLesson(2, 3)).toEqual({ fresh: 2, reviews: 3 })
    expect(lessonMinutes(5, 8)).toBe(3)
    expect(lessonMinutes(0, 15)).toBe(2)
    expect(lessonMinutes(1, 0)).toBe(1)
  })
})

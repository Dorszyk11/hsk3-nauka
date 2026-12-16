import { describe, expect, it } from 'vitest'
import {
  addDays,
  dayKey,
  daysBetween,
  dueTodayCount,
  endOfStudyDay,
  inProgress,
  lessonLeft,
  lessonMinutes,
  lostStreak,
  nextLesson,
  plural,
  practiceCount,
  reminderText,
  streakDays,
  studiedDays,
} from '../../src/lib/core'
import type { ExLog, LogRec, QItem, SavedLesson } from '../../src/lib/types'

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
  it('do uratowania: tylko gdy wczoraj nic, a przedwczoraj seria trwała', () => {
    const days = new Set(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'])
    expect(lostStreak(days, '2026-12-16')).toBe(4)
    // nauka dzisiaj nie odbiera możliwości uratowania wczoraj
    expect(lostStreak(new Set([...days, '2026-12-16']), '2026-12-16')).toBe(4)
    expect(lostStreak(days, '2026-12-15')).toBe(0)
    // dwa dni przerwy: za późno
    expect(lostStreak(days, '2026-12-17')).toBe(0)
    expect(lostStreak(new Set(), '2026-12-16')).toBe(0)
  })
  it('lekcja za wczoraj zalicza wczoraj, a nie dzień, w którym powstała', () => {
    const log = (s: string): LogRec => ({ t: at(s), k: '1', r: 3, s: 2, i: 3 })
    const logs = [log('2026-12-14T18:00:00'), log('2026-12-16T18:01:00'), log('2026-12-16T18:05:00')]
    const rescue: ExLog = { t: at('2026-12-16T18:05:00'), kind: 'rescue', ok: 1, n: 1, day: '2026-12-15', from: at('2026-12-16T18:00:00') }
    expect([...studiedDays(logs)].sort()).toEqual(['2026-12-14', '2026-12-16'])
    const days = studiedDays(logs, [rescue])
    expect([...days].sort()).toEqual(['2026-12-14', '2026-12-15'])
    expect(streakDays(days, '2026-12-16')).toBe(2)
    expect(lostStreak(days, '2026-12-16')).toBe(0)
    // lekcja za wczoraj w toku: jeszcze nic nie zalicza
    const open = { ...saved([qi('1', false, 'review')], '2026-12-16'), rescue: { day: '2026-12-15', from: rescue.from! } }
    expect([...studiedDays(logs, [], open)]).toEqual(['2026-12-14'])
    // potem dzisiejsza lekcja: dzisiaj też się liczy
    const both = studiedDays([...logs, log('2026-12-16T18:20:00')], [rescue])
    expect(streakDays(both, '2026-12-16')).toBe(3)
    // zwykłe ćwiczenia nie zaliczają dnia
    expect(studiedDays([], [{ t: at('2026-12-16T10:00:00'), kind: 'gap', ok: 5, n: 5 }]).size).toBe(0)
  })
})

describe('liczniki', () => {
  it('liczy karty do końca dnia', () => {
    const now = at('2026-12-11T10:00:00')
    const c = (due: number) => ({ due, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 as const })
    expect(dueTodayCount({ a: c(now - 1000), b: c(at('2026-12-12T03:00:00')), d: c(at('2026-12-12T05:00:00')) }, now)).toBe(2)
  })
  it('polska odmiana', () => {
    expect([1, 2, 5, 12, 22, 25].map((n) => plural(n, 'słowo', 'słowa', 'słów'))).toEqual(['słowo', 'słowa', 'słów', 'słów', 'słowa', 'słów'])
  })
  it('treść przypomnienia: jedna lekcja, seria i ratowanie serii', () => {
    expect(reminderText(1, false, 5)).toEqual({ title: 'Czas na chiński 学习', body: 'Na dziś: 1 lekcja, ok. 5 minut. Seria: 5 dni.' })
    expect(reminderText(1, false, 0).body).toBe('Na dziś: 1 lekcja, ok. 5 minut.')
    expect(reminderText(1, true, 0).title).toBe('Dokończ lekcję 学习')
    expect(reminderText(1, false, 0, 4).body).toBe('Na dziś: 1 lekcja, ok. 5 minut. Zrób też wczorajszą, a uratujesz serię 4 dni.')
    expect(reminderText(0, false, 0).title).toContain('Cel na dziś')
    expect(reminderText(0, false, 4).body).toContain('Seria: 4 dni')
    expect(reminderText(0, false, 1, 1).body).toBe('Zrób jeszcze wczorajszą lekcję, a uratujesz serię 1 dnia.')
  })
})

const qi = (key: string, isNew: boolean, step: QItem['step']): QItem => ({ key, wordId: parseInt(key), dir: 'r', isNew, step, miss: 0 })
const saved = (queue: QItem[], day = '2026-12-12'): SavedLesson => ({ day, queue, goal: 10, units: 2, stats: { reviews: 0, fresh: 0, ok: 0 }, learned: [] })

describe('lekcja dnia', () => {
  it('cel to zawsze jedna lekcja, niezależnie od liczby słów i powtórek', () => {
    expect(lessonLeft(0, false, 5, 0)).toBe(1)
    expect(lessonLeft(0, false, 5, 300)).toBe(1)
    expect(lessonLeft(0, false, 0, 3)).toBe(1)
    expect(lessonLeft(0, false, 0, 0)).toBe(0)
    // w toku: zostały np. same zadania utrwalające
    expect(lessonLeft(0, true, 0, 0)).toBe(1)
    expect(lessonLeft(1, false, 5, 300)).toBe(0)
    // dodatkowa lekcja w toku nie przywraca celu
    expect(lessonLeft(1, true, 5, 300)).toBe(0)
  })
  it('lekcja w toku tylko z dzisiaj', () => {
    const q = [qi('501', true, 'choice')]
    expect(inProgress(saved(q), '2026-12-12')).toBe(true)
    expect(inProgress(saved(q), '2026-12-13')).toBe(false)
    expect(inProgress(saved([]), '2026-12-12')).toBe(false)
    expect(inProgress(null, '2026-12-12')).toBe(false)
  })
  it('następna lekcja, zadania utrwalające i czas', () => {
    expect(nextLesson(5, 20)).toEqual({ fresh: 5, reviews: 15 })
    expect(nextLesson(0, 20)).toEqual({ fresh: 0, reviews: 20 })
    expect(nextLesson(2, 3)).toEqual({ fresh: 2, reviews: 3 })
    // duże zaległości: dzień samych powtórek
    expect(nextLesson(5, 30)).toEqual({ fresh: 5, reviews: 15 })
    expect(nextLesson(5, 31)).toEqual({ fresh: 0, reviews: 25 })
    expect(practiceCount(5)).toBe(2)
    expect(practiceCount(2)).toBe(5)
    expect(practiceCount(0)).toBe(0)
    expect(lessonMinutes(5, 6, 2)).toBe(3)
    expect(lessonMinutes(0, 15)).toBe(2)
    expect(lessonMinutes(1, 0)).toBe(1)
  })
})

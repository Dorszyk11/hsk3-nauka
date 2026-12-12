import { describe, expect, it } from 'vitest'
import { cards, finishLesson, hooks, isSnapshot, lesson, lessonsDone, loadAll, logs, persist, restore, saveLesson, settings, snapshot } from '../../src/lib/store'
import type { SavedLesson } from '../../src/lib/types'
import { DAY_MS, endOfStudyDay } from '../../src/lib/core'
import { currentLesson, lessonsDoneToday, lessonsLeftToday, now, rateCard, triageMark, undoRate, undoTriage } from '../../src/lib/actions'

describe('zapis w IndexedDB', () => {
  it('ocena zapisuje kartę i historię, a po ponownym wczytaniu są na miejscu', async () => {
    rateCard('501', 3, new Date('2026-12-11T10:00:00').getTime())
    await persist('cards', 'logs', 'settings')
    cards.value = {}
    logs.value = []
    await loadAll()
    expect(cards.value['501']).toBeTruthy()
    expect(logs.value.length).toBe(1)
  })
  it('cofnięcie oceny przywraca stan', () => {
    const before = cards.value['501']
    const { undo } = rateCard('501', 1)
    undoRate(undo)
    expect(cards.value['501']).toEqual(before)
    expect(logs.value.length).toBe(1)
  })
  it('fiszki w drugą stronę: karta „p” powstaje przy przejściu do powtórek, ale nie w trybie geniusz', () => {
    const at = new Date('2026-12-11T10:00:00').getTime()
    const review = { due: at, stability: 10, difficulty: 5, scheduled_days: 10, learning_steps: 0, reps: 3, lapses: 0, state: 2 as const, last_review: at - 10 * 86_400_000 }
    const before = settings.value
    cards.value = { ...cards.value, '600': review, '601': review }
    settings.value = { ...before, production: true, genius: false }
    rateCard('600', 3, at)
    expect(cards.value['600p'].due).toBe(endOfStudyDay(at))
    settings.value = { ...before, production: true, genius: true }
    rateCard('601', 3, at)
    expect(cards.value['601p']).toBeUndefined()
    settings.value = before
  })
  it('nowe słowo po pierwszej ocenie wraca następnego dnia nauki (4:00), kolejna ocena bez przycinania', () => {
    const at = new Date('2026-12-11T15:00:00').getTime()
    rateCard('700', 3, at)
    expect(cards.value['700'].due).toBe(endOfStudyDay(at))
    const later = endOfStudyDay(at) + 3_600_000
    expect(rateCard('700', 3, later).rec.due - later).toBeGreaterThan(DAY_MS)
  })
  it('przegląd „znam” tworzy kartę w powtórkach, cofnięcie ją usuwa', () => {
    const u = triageMark(7, true)
    expect(cards.value['7'].state).toBe(2)
    undoTriage(u)
    expect(cards.value['7']).toBeUndefined()
  })
  it('kopia zapasowa: eksport i import', async () => {
    const snap = JSON.parse(JSON.stringify(snapshot()))
    expect(isSnapshot(snap)).toBe(true)
    expect(isSnapshot({ foo: 1 })).toBe(false)
    cards.value = {}
    settings.value = { ...settings.value, lang: 'en' }
    await restore(snap)
    expect(cards.value['501']).toBeTruthy()
    expect(settings.value.lang).toBe('pl')
  })
})

describe('lekcja w toku i licznik lekcji (tylko na urządzeniu)', () => {
  const l: SavedLesson = {
    day: '2026-12-12',
    queue: [{ key: '501', wordId: 501, dir: 'r', isNew: true, step: 'choice', miss: 0 }],
    goal: 3,
    units: 1,
    stats: { reviews: 0, fresh: 0, ok: 0 },
    learned: [],
  }
  it('zapis, odczyt po ponownym wczytaniu i koniec lekcji, bez wysyłania do chmury', async () => {
    const calls: string[][] = []
    const prev = hooks.changed
    hooks.changed = (k) => void calls.push(k)
    await saveLesson(l)
    lesson.value = null
    await loadAll()
    expect(lesson.value).toEqual(l)
    await finishLesson('2026-12-12')
    await finishLesson('2026-12-12')
    expect(lessonsDone.value).toEqual({ day: '2026-12-12', n: 2 })
    await finishLesson('2026-12-13')
    expect(lessonsDone.value).toEqual({ day: '2026-12-13', n: 1 })
    lesson.value = l
    lessonsDone.value = { day: '', n: 0 }
    await loadAll()
    expect(lesson.value).toBeNull()
    expect(lessonsDone.value).toEqual({ day: '2026-12-13', n: 1 })
    expect(calls).toEqual([])
    hooks.changed = prev
  })
  it('lekcja z innego dnia nie jest w toku i nie liczy się do zostałych', () => {
    now.value = new Date('2026-12-12T12:00:00').getTime()
    lesson.value = l
    expect(currentLesson.value).toBe(l)
    const withLesson = lessonsLeftToday.value
    lesson.value = { ...l, day: '2026-12-11' }
    expect(currentLesson.value).toBeNull()
    expect(lessonsLeftToday.value).toBeLessThan(withLesson + 1)
    lessonsDone.value = { day: '2026-12-11', n: 4 }
    expect(lessonsDoneToday.value).toBe(0)
    lessonsDone.value = { day: '2026-12-12', n: 2 }
    expect(lessonsDoneToday.value).toBe(2)
    lesson.value = null
  })
})

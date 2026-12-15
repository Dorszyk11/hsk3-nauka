import { describe, expect, it } from 'vitest'
import { cards, finishLesson, hooks, isSnapshot, lesson, lessonsDone, loadAll, logs, persist, prio, readPlan, restore, saveLesson, settings, snapshot, triage } from '../../src/lib/store'
import type { SavedLesson } from '../../src/lib/types'
import { DAY_MS, endOfStudyDay, newLessonsFromPlan } from '../../src/lib/core'
import { currentLesson, groupOf, lessonsDoneToday, lessonsLeftToday, lessonsPerDayPlan, newPlanned, nextTopic, now, rateCard, syncPlan, today, triageMark, undoRate, undoTriage, upcoming } from '../../src/lib/actions'
import { TOPICS } from '../../src/lib/topics'
import { WORDS } from '../../src/lib/data'
import type { CardRec } from '../../src/lib/types'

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

describe('lekcje według tematów', () => {
  it('lekcja nie przechodzi przez granicę tematu; lekcja w toku nie liczy swoich słów drugi raz', () => {
    const t0 = new Date('2026-12-15T12:00:00').getTime()
    now.value = t0
    const before = { cards: cards.value, triage: triage.value, settings: settings.value, prio: prio.value, lesson: lesson.value }
    const known: CardRec = { due: t0 + 30 * 86_400_000, stability: 30, difficulty: 5, scheduled_days: 30, learning_steps: 0, reps: 3, lapses: 0, state: 2, last_review: t0 - 86_400_000 }
    const first = TOPICS[0]
    triage.value = Object.fromEntries(WORDS.filter((w) => w.l < 3).map((w) => [w.id, 'u' as const]))
    settings.value = { ...settings.value, newMode: 'manual', newPerDay: 10, genius: false }
    prio.value = []
    lesson.value = null
    cards.value = Object.fromEntries(first.words.slice(0, first.words.length - 3).map((id) => [String(id), known]))
    // 3 ostatnie słowa pierwszego tematu, potem następny temat po równo (16 słów → 4 × 4); 3 + 4 + 4 przy limicie 10
    expect(upcoming.value.map((g) => g.length)).toEqual([3, 4, 4])
    expect(upcoming.value[0]).toEqual(first.words.slice(-3))
    expect(lessonsLeftToday.value).toBe(3)
    expect(nextTopic.value).toBe(first.pl)

    lesson.value = {
      day: '2026-12-15',
      queue: first.words.slice(-3).map((id) => ({ key: String(id), wordId: id, dir: 'r' as const, isNew: true, step: 'intro' as const, miss: 0 })),
      goal: 9,
      units: 0,
      stats: { reviews: 0, fresh: 0, ok: 0 },
      learned: [],
      topic: first.id,
    }
    expect(upcoming.value.map((g) => g.length)).toEqual([4, 4])
    expect(lessonsLeftToday.value).toBe(3)

    // „ucz teraz” to osobna grupa przed tematami
    lesson.value = null
    const picks = TOPICS[5].words.slice(0, 3)
    prio.value = picks
    expect(groupOf(picks[0])).toBe('prio')
    expect(upcoming.value[0]).toEqual(picks)
    expect(nextTopic.value).toBe('Wybrane słowa')

    cards.value = before.cards
    triage.value = before.triage
    settings.value = before.settings
    prio.value = before.prio
    lesson.value = before.lesson
  })
})

describe('plan dnia dla przypomnienia i ekranu „Dziś”', () => {
  it('z wczorajszego planu service worker liczy tyle lekcji, ile apka następnego dnia; plan odświeża się sam', async () => {
    await loadAll()
    const t0 = new Date('2026-12-15T12:00:00').getTime()
    now.value = t0
    const before = { cards: cards.value, triage: triage.value, settings: settings.value, prio: prio.value, lesson: lesson.value }
    const later: CardRec = { due: t0 + 30 * 86_400_000, stability: 30, difficulty: 5, scheduled_days: 30, learning_steps: 0, reps: 3, lapses: 0, state: 2, last_review: t0 - 86_400_000 }
    const first = TOPICS[0]
    triage.value = Object.fromEntries(WORDS.filter((w) => w.l < 3).map((w) => [w.id, 'u' as const]))
    settings.value = { ...settings.value, newMode: 'manual', newPerDay: 10, genius: false }
    prio.value = []
    lesson.value = null
    cards.value = Object.fromEntries(first.words.slice(0, 8).map((id) => [String(id), later]))
    const tick = () => new Promise((r) => setTimeout(r, 30))

    // „Dziś” pokazuje słowa z zaplanowanych lekcji (4 + 4 + 4), nie sam limit 10; ustawienia: 3 lekcje dziennie
    expect(upcoming.value.map((g) => g.length)).toEqual([4, 4, 4])
    expect(newPlanned.value).toBe(12)
    expect(lessonsPerDayPlan.value).toBe(3)

    syncPlan()
    await tick()
    const yesterday = await readPlan()
    now.value = t0 + DAY_MS
    expect(today.value).toBe('2026-12-16')
    expect(newLessonsFromPlan(yesterday, today.value)).toBe(upcoming.value.length)

    // zmiana kart (np. z chmury) bez akcji w apce: plan zapisuje się sam
    cards.value = Object.fromEntries(first.words.map((id) => [String(id), later]))
    await tick()
    const fresh = await readPlan()
    expect(fresh?.day).toBe('2026-12-16')
    expect(fresh?.newLessons).toBe(upcoming.value.length)
    expect(fresh?.ahead?.slice(0, upcoming.value.length)).toEqual(upcoming.value.map((g) => g.length))

    // lekcja w toku: jej nowe słowa liczą się w „dziś N nowych słów”
    lesson.value = {
      day: '2026-12-16',
      queue: TOPICS[1].words.slice(0, 2).map((id) => ({ key: String(id), wordId: id, dir: 'r' as const, isNew: true, step: 'intro' as const, miss: 0 })),
      goal: 6,
      units: 0,
      stats: { reviews: 0, fresh: 0, ok: 0 },
      learned: [],
    }
    expect(newPlanned.value).toBe(2 + upcoming.value.flat().length)

    now.value = t0
    cards.value = before.cards
    triage.value = before.triage
    settings.value = before.settings
    prio.value = before.prio
    lesson.value = before.lesson
  })
})

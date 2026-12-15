import { describe, expect, it } from 'vitest'
import { lessonGroups, lessonTopic, newQueue, perDay, PRIO_GROUP, triageQueue } from '../../src/lib/plan'
import { buildQueue, dropUnknown, freshenQueue, isYoung, lessonUnits, relearnStep, reviewRating, reviewStep, scheduleStep, type QItem } from '../../src/lib/session'
import { dueTodayCount, endOfStudyDay, lessonPending } from '../../src/lib/core'
import { DEFAULT_SETTINGS } from '../../src/lib/store'
import type { CardRec, Word } from '../../src/lib/types'

const w = (id: number, l: 1 | 2 | 3, t: Word['t']): Word => ({ id, h: `字${id}`, p: 'zi', pl: 'x', en: 'x', l, t })
const WORDS: Word[] = [w(1, 1, 'A'), w(2, 1, 'A'), w(3, 2, 'B'), w(501, 3, 'B'), w(502, 3, 'A'), w(503, 3, 'C'), w(504, 3, 'A')]
const card = (due: number): CardRec => ({ due, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 })
/** Słowo znane od dawna: w lekcji jako zwykła fiszka. */
const mature = (due: number): CardRec => ({ ...card(due), stability: 10, scheduled_days: 10, reps: 3 })

describe('kolejka nowych słów', () => {
  it('najpierw „ucz teraz”, potem zapomniane z HSK 1–2, potem HSK 3 grupami A→B→C', () => {
    const q = newQueue(WORDS, {}, { 2: 'u', 1: 'k' }, [503])
    expect(q).toEqual([503, 2, 502, 504, 501])
  })
  it('pomija słowa z kartą i nieprzejrzane HSK 1–2', () => {
    const q = newQueue(WORDS, { '502': card(0) }, {}, [])
    expect(q).toEqual([504, 501, 503])
  })
  it('z kolejnością tematów: „ucz teraz”, potem słowa tematów po kolei, na końcu słowa spoza tematów', () => {
    const q = newQueue(WORDS, { '504': card(0) }, { 1: 'u', 3: 'u' }, [503], [3, 502, 1, 504, 2, 503])
    // 2: nieprzejrzane HSK 1–2, 504: ma kartę, 503: już z „ucz teraz”, 501: spoza tematów
    expect(q).toEqual([503, 3, 502, 1, 501])
  })
  it('lekcje: granica tematu, temat po równo do 5 słów, limit dnia bez urywania lekcji', () => {
    const g = (id: number) => (id <= 3 ? 'a' : 'b')
    const q = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    expect(lessonGroups(q, 10, g)).toEqual([[1, 2, 3], [4, 5, 6], [7, 8, 9]])
    expect(lessonGroups(q, 4, g)).toEqual([[1, 2, 3], [4, 5, 6]])
    expect(lessonGroups(q, 0, g)).toEqual([])
    // końcówki krótsze niż 3 słowa łączą się z następną grupą
    expect(lessonGroups([4, 1, 5], 10, g)).toEqual([[4, 1, 5]])
    expect(lessonGroups([1, 4, 5, 6, 7, 8], 10, g).map((x) => x.length)).toEqual([3, 3])
    expect(lessonTopic([1, 4, 5], g)).toBe('b')
    expect(lessonTopic([1, 4], g)).toBe('a')
    const twelve = Array.from({ length: 12 }, (_, i) => 10 + i)
    expect(lessonGroups(twelve, 99, () => 'x').map((x) => x.length)).toEqual([4, 4, 4])
    expect(lessonGroups(twelve.slice(0, 11), 99, () => 'x').map((x) => x.length)).toEqual([4, 4, 3])
    expect(lessonGroups(twelve.slice(0, 5), 99, () => 'x').map((x) => x.length)).toEqual([5])
    // dzienny limit: lekcja wchodzi, gdy przekracza go najwyżej o 2 słowa
    expect(lessonGroups(twelve, 10, () => 'x').map((x) => x.length)).toEqual([4, 4, 4])
    expect(lessonGroups(twelve.slice(0, 8), 5, () => 'x').map((x) => x.length)).toEqual([4])
    expect(lessonGroups(twelve.slice(0, 8), 2, () => 'x').map((x) => x.length)).toEqual([4])
    expect(lessonGroups(twelve.slice(0, 8), 1, () => 'x').map((x) => x.length)).toEqual([])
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
    const cards = { '1': card(300), '2': card(100), '3': card(200), '4': card(50), '9': card(5 * 86_400_000) }
    const q = buildQueue(cards, [501, 502], 1000)
    expect(q.map((x) => x.key)).toEqual(['4', '2', '3', '501', '1', '502'])
    expect(q[3].isNew).toBe(true)
  })
  it('nowe słowo zaczyna od poznania, dobrze znane słowo to zwykła fiszka', () => {
    const q = buildQueue({ '1': mature(10) }, [501], 1000)
    expect(q.map((x) => [x.key, x.step, x.miss])).toEqual([
      ['1', 'review', 0],
      ['501', 'intro', 0],
    ])
  })
  it('następny krok wraca 3 pozycje dalej, a przy krótkiej kolejce na koniec', () => {
    const long = buildQueue({}, [1, 2, 3, 4, 5, 6, 7], 0)
    const mid = scheduleStep(long.slice(1), long[0], 'choice')
    expect(mid.map((x) => `${x.key}${x.step[0]}`)).toEqual(['2i', '3i', '4i', '1c', '5i', '6i', '7i'])
    // za wstawionym krokiem zostałaby jedna karta: krok idzie na koniec, żeby ostatnie słowo nie zostało samo
    const q = buildQueue({}, [1, 2, 3, 4, 5], 0)
    const next = scheduleStep(q.slice(1), q[0], 'choice')
    expect(next.map((x) => `${x.key}${x.step[0]}`)).toEqual(['2i', '3i', '4i', '5i', '1c'])
    const short = scheduleStep([q[1]], q[0], 'build')
    expect(short.map((x) => `${x.key}${x.step[0]}`)).toEqual(['2i', '1b'])
  })
  it('2–15 nowych słów i 0–6 powtórek: kroki jednego słowa nigdy nie idą po sobie', () => {
    const order = { intro: 'choice', choice: 'build' } as const
    for (let n = 2; n <= 15; n++) {
      for (let r = 0; r <= 6; r++) {
        const cards = Object.fromEntries(Array.from({ length: r }, (_, i) => [String(900 + i), card(10 + i)]))
        let q: QItem[] = buildQueue(cards, Array.from({ length: n }, (_, i) => i + 1), 1000)
        let prev = ''
        while (q.length) {
          const it = q[0]
          expect(it.key, `${n} nowych, ${r} powtórek`).not.toBe(prev)
          prev = it.key
          const nxt = it.isNew && (it.step === 'intro' || it.step === 'choice') ? order[it.step] : null
          q = nxt ? scheduleStep(q.slice(1), it, nxt) : q.slice(1)
        }
      }
    }
  })
  it('tryb geniusz: karta w drugą stronę czeka, gdy słowo było dziś powtarzane', () => {
    const now = new Date('2026-12-12T12:00:00').getTime()
    const done = { ...card(now + 3 * 86_400_000), last_review: now - 3_600_000 }
    const cards = { '20': done, '20p': card(now - 10), '21p': card(now - 10) }
    expect(buildQueue(cards, [], now, { genius: true }).map((x) => x.key)).toEqual(['21p'])
    expect(dueTodayCount(cards, now, { genius: true })).toBe(1)
    expect(dueTodayCount(cards, now)).toBe(2)
  })
  it('tryb geniusz: karta w drugą stronę odpada, gdy w sesji jest już to samo słowo', () => {
    const cards = { '12': card(10), '12p': card(20), '13p': card(30) }
    expect(buildQueue(cards, [], 1000, { genius: true }).map((x) => x.key)).toEqual(['12', '13p'])
    expect(buildQueue(cards, [], 1000).map((x) => x.key)).toEqual(['12', '12p', '13p'])
  })
  it('same nowe słowa, wszystko zaliczane: to samo słowo pod rząd tylko, gdy nic innego nie zostało', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 9, 15]) {
      let q: QItem[] = buildQueue({}, Array.from({ length: n }, (_, i) => i + 1), 0)
      const order = { intro: 'choice', choice: 'build' } as const
      let steps = 0
      while (q.length) {
        const it = q[0]
        const others = q.slice(1).some((x) => x.key !== it.key)
        const nxt = it.step === 'intro' || it.step === 'choice' ? order[it.step] : null
        q = nxt ? scheduleStep(q.slice(1), it, nxt) : q.slice(1)
        if (others && q.length) expect(q[0].key, `${n} słów, krok ${steps}`).not.toBe(it.key)
        steps++
      }
      expect(steps).toBe(3 * n)
    }
  })
})

describe('lekcja', () => {
  it('młoda karta wraca jako ćwiczenie, dobrze znana jako fiszka, w trybie geniusz zawsze wpisywanie', () => {
    expect(isYoung(card(0))).toBe(true)
    expect(isYoung(mature(0))).toBe(false)
    expect(isYoung({ ...mature(0), state: 1 })).toBe(true)
    // ostatnio „Nie wiem” (odstęp do 1 dnia): łatwiejszy wybór z 4
    expect(reviewStep(card(0), 'r', false)).toBe('choice')
    expect(reviewStep({ ...card(0), scheduled_days: 3 }, 'r', false)).toBe('build')
    expect(reviewStep(card(0), 'p', false)).toBe('build')
    expect(reviewStep(mature(0), 'r', false)).toBe('review')
    expect(reviewStep(mature(0), 'p', false)).toBe('review')
    expect(reviewStep(card(0), 'r', true)).toBe('review')
  })
  it('powtórki w lekcji: wszystko z terminem przed końcem dnia nauki, od najstarszych, bez jutrzejszych', () => {
    const now = new Date('2026-12-12T12:00:00').getTime()
    const cards = { '1': mature(now + 2 * 3_600_000), '2': mature(endOfStudyDay(now)), '3': mature(now - 1) }
    expect(buildQueue(cards, [], now).map((x) => x.key)).toEqual(['3', '1'])
    expect(buildQueue({ '1': card(now - 1) }, [], now)[0]).toMatchObject({ step: 'choice', isNew: false, miss: 0 })
  })
  it('limit powtórek w lekcji', () => {
    const cards = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(900 + i), mature(10 + i)]))
    expect(buildQueue(cards, [501], 1000, { maxReviews: 8 }).filter((x) => !x.isNew).length).toBe(8)
  })
  it('jednostki paska: nowe słowo to 3 kroki, powtórka 1', () => {
    expect(lessonUnits(buildQueue({ '1': mature(0), '2': card(0) }, [501, 502], 1000))).toBe(2 + 6)
    expect(lessonUnits([])).toBe(0)
  })
  it('wznowiona lekcja pomija słowa zmienione w międzyczasie (np. z chmury)', () => {
    const now = new Date('2026-12-12T12:00:00').getTime()
    const it = (key: string, isNew: boolean, step: QItem['step'], rated?: boolean): QItem => ({ key, wordId: +key, dir: 'r', isNew, step, miss: 0, rated })
    const q = [it('501', true, 'choice'), it('502', true, 'build'), it('7', false, 'review'), it('8', false, 'choice'), it('9', false, 'choice', true)]
    const cards = { '501': mature(now + 86_400_000), '7': mature(endOfStudyDay(now) + 1), '8': card(now - 1), '9': mature(now + 2 * 86_400_000) }
    expect(freshenQueue(q, cards, now).map((x) => x.key)).toEqual(['502', '8', '9'])
  })
  it('zła odpowiedź na powtórkę wraca do skutku: wybór z 4, w drugą stronę kafelki, w trybie geniusz wpisywanie', () => {
    const r: QItem = { key: '12', wordId: 12, dir: 'r', isNew: false, step: 'review', miss: 0 }
    expect(relearnStep(r, false)).toBe('choice')
    expect(relearnStep({ ...r, key: '12p', dir: 'p' }, false)).toBe('build')
    expect(relearnStep(r, true)).toBe('build')
    // ostatnie słowo lekcji: wraca od razu, lekcja trwa dalej
    expect(scheduleStep([], { ...r, rated: true }, 'choice')).toEqual([{ ...r, rated: true, step: 'choice' }])
  })
})

describe('lekcja z różnymi zadaniami', () => {
  const px: QItem = { key: 'x0:7', wordId: 7, dir: 'r', isNew: false, step: 'pairs', miss: 0, practice: true, ids: [7, 8, 9, 10, 11] }
  it('powtórki dostają zadanie z `vary`, nowe słowa zaczynają od poznania, zadania utrwalające na końcu', () => {
    const cards = { '1': mature(10), '2': card(20) }
    const q = buildQueue(cards, [501, 502], 1000, { vary: (x) => (x.step === 'review' ? 'order' : 'gap'), extra: [px] })
    expect(q.map((x) => [x.key, x.step])).toEqual([
      ['1', 'order'],
      ['2', 'gap'],
      ['501', 'intro'],
      ['502', 'intro'],
      ['x0:7', 'pairs'],
    ])
  })
  it('zadanie utrwalające: nie liczy się jako powtórka w toku i zostaje przy wznowieniu', () => {
    const now = new Date('2026-12-15T12:00:00').getTime()
    const q: QItem[] = [{ key: '5', wordId: 5, dir: 'r', isNew: false, step: 'order', miss: 0 }, px]
    const l = { day: '2026-12-15', queue: q, goal: 2, units: 0, stats: { reviews: 0, fresh: 0, ok: 0 }, learned: [] }
    expect(lessonPending(l, '2026-12-15')).toEqual({ fresh: 0, reviews: 1 })
    expect(lessonPending({ ...l, queue: [px] }, '2026-12-15')).toEqual({ fresh: 0, reviews: 0 })
    expect(freshenQueue([px], {}, now)).toEqual([px])
    expect(lessonUnits([px, ...q])).toBe(3)
  })
})

describe('ocena powtórki jako zadania', () => {
  it('dobrze = Dobrze, z podpowiedzią = Trudne; źle przy zadaniu o słowie = Nie wiem, przy zdaniu = Trudne', () => {
    expect(reviewRating('choice', true, false)).toBe(3)
    expect(reviewRating('build', true, true)).toBe(2)
    for (const step of ['choice', 'build', 'pinyin', 'gap'] as const) expect(reviewRating(step, false, false)).toBe(1)
    // ułóż zdanie / co znaczy to zdanie: pomyłka może dotyczyć szyku albo innych słów, nie samego słowa
    expect(reviewRating('order', false, false)).toBe(2)
    expect(reviewRating('meaning', false, false)).toBe(2)
  })
})

describe('słowa „ucz teraz”', () => {
  it('osobna lekcja „Wybrane słowa”, nawet z 1–2 słowami: nie łączą się z tematem', () => {
    const g = (id: number) => (id < 10 ? PRIO_GROUP : 'temat')
    expect(lessonGroups([1, 20, 21, 22, 23], 10, g)).toEqual([[1], [20, 21, 22, 23]])
    expect(lessonGroups([1, 2, 20, 21, 22, 23], 10, g)).toEqual([[1, 2], [20, 21, 22, 23]])
    // krótki temat dalej łączy się z następnym
    const t = (id: number) => (id < 10 ? PRIO_GROUP : id < 30 ? 'a' : 'b')
    expect(lessonGroups([1, 20, 30, 31, 32], 10, t)).toEqual([[1], [20, 30, 31, 32]])
  })
})

describe('lekcja bez słów spoza listy', () => {
  it('pomija zadania ze słowem, którego nie ma w danych, i pary z mniej niż 2 znanymi słowami', () => {
    const has = (id: number) => id < 1000
    const q = (wordId: number, extra: Partial<QItem> = {}): QItem => ({ key: String(wordId), wordId, dir: 'r', isNew: false, step: 'review', miss: 0, ...extra })
    const queue = [q(5), q(99999), q(6, { step: 'pairs', practice: true, key: 'x0:6', ids: [6, 99998, 99999] }), q(7, { step: 'pairs', practice: true, key: 'x1:7', ids: [7, 8, 99999] })]
    expect(dropUnknown(queue, has).map((x) => x.key)).toEqual(['5', 'x1:7'])
    expect(dropUnknown(queue, has)[1].ids).toEqual([7, 8])
  })
})

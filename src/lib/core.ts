// Logika bez DOM i bez danych słówek: używa jej apka i service worker.
import type { CardRec, DayPlan, SavedLesson } from './types'

export const DAY_MS = 86_400_000
/** Dzień nauki zaczyna się o 4:00 rano (jak w Anki), żeby nauka po północy liczyła się do poprzedniego dnia. */
export const DAY_START_HOUR = 4

export function dayKey(ts: number): string {
  const d = new Date(ts - DAY_START_HOUR * 3_600_000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

/** Koniec bieżącego dnia nauki (najbliższa 4:00). */
export function endOfStudyDay(ts: number): number {
  const d = new Date(ts)
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), DAY_START_HOUR, 0, 0, 0)
  if (end.getTime() <= ts) end.setDate(end.getDate() + 1)
  return end.getTime()
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Liczba dni kalendarzowych od dnia `from` do dnia `to` (klucze RRRR-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY_MS)
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + n)
  return dayKey(d.getTime() + DAY_START_HOUR * 3_600_000)
}

/** Seria: kolejne dni z nauką, licząc od dziś (albo od wczoraj, jeśli dziś jeszcze nic). */
export function streakDays(days: Set<string>, today: string): number {
  const start = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(addDays(start, -n))) n++
  return n
}

/** Karty do powtórki teraz (due <= now). */
export function dueKeys(cards: Record<string, CardRec>, now: number): string[] {
  return Object.keys(cards)
    .filter((k) => cards[k].due <= now)
    .sort((a, b) => cards[a].due - cards[b].due)
}

/**
 * Tryb geniusz: karta w drugą stronę („12p”) pyta o to samo co „12” (znaczenie → znaki).
 * Czeka więc, gdy „12” jest dziś do powtórki albo było dziś powtarzane.
 */
export function reverseWaits(cards: Record<string, CardRec>, key: string, now: number): boolean {
  if (!key.endsWith('p')) return false
  const base = cards[key.slice(0, -1)]
  if (!base) return false
  const end = endOfStudyDay(now)
  return base.due < end || (base.last_review ?? 0) >= end - DAY_MS
}

/** Ile kart przypada do końca dzisiejszego dnia nauki. */
export function dueTodayCount(cards: Record<string, CardRec>, now: number, opts: { genius?: boolean } = {}): number {
  const end = endOfStudyDay(now)
  let n = 0
  for (const k in cards) if (cards[k].due < end && !(opts.genius && reverseWaits(cards, k, now))) n++
  return n
}

export function newLeftToday(plan: DayPlan | undefined, today: string): number {
  if (!plan) return 0
  if (plan.day !== today) return plan.perDay
  return Math.max(0, plan.perDay - plan.introduced)
}

export function plural(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10
  const n100 = n % 100
  if (n === 1) return one
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few
  return many
}

/** Lekcja: do 5 nowych słów z jednego tematu, do 6 powtórek i zadania utrwalające; lekcja samych powtórek ma do 15. */
export const LESSON_NEW = 5
export const LESSON_REVIEWS = 6
export const REVIEW_LESSON = 15

/** Zadania utrwalające na koniec lekcji: 2, a krótsza lekcja (koniec tematu) dostaje tyle więcej, ile brakuje słów. */
export function practiceCount(fresh: number): number {
  return fresh > 0 ? 2 + Math.max(0, LESSON_NEW - fresh) : 0
}

export interface LessonSize {
  fresh: number
  reviews: number
}

/** Co zostało w lekcji w toku z dzisiaj: różne nowe słowa i powtórki jeszcze bez oceny (bez zadań utrwalających). */
export function lessonPending(l: SavedLesson | null | undefined, today: string): LessonSize | null {
  if (!l || l.day !== today || !l.queue.length) return null
  const fresh = new Set(l.queue.filter((q) => q.isNew).map((q) => q.wordId)).size
  const reviews = new Set(l.queue.filter((q) => !q.isNew && !q.rated && !q.practice).map((q) => q.key)).size
  return { fresh, reviews }
}

/**
 * Ile lekcji zostało na dziś: lekcje z nowymi słowami (każda bierze do 6 powtórek), nadwyżka powtórek po 15.
 * Lekcja w toku liczy się jako jedna, a jej powtórki nie drugi raz (jej nowych słów nie ma już w `newLessons`).
 */
export function lessonsLeft(newLessons: number, due: number, pending: LessonSize | null): number {
  const reviews = Math.max(0, due - (pending?.reviews ?? 0))
  const rest = Math.max(0, reviews - newLessons * LESSON_REVIEWS)
  return (pending ? 1 : 0) + newLessons + Math.ceil(rest / REVIEW_LESSON)
}

/**
 * Ile kolejnych lekcji (o wielkościach `sizes`) mieści się w dziennym limicie nowych słów: lekcja wchodzi, gdy
 * przekracza limit najwyżej o 2 słowa (10 dziennie → 4 + 4 + 4, 5 dziennie → jedna lekcja 4 słów).
 */
export function lessonsWithin(sizes: number[], limit: number): number {
  let used = 0
  let n = 0
  for (const size of sizes) {
    if (used >= limit || size > limit - used + 2) break
    used += size
    n++
  }
  return n
}

/**
 * Lekcje z nowymi słowami na dziś dla service workera (nie zna tematów): liczba zapisana przez apkę w planie z dzisiaj.
 * Gdy plan jest z innego dnia, ta sama reguła co w apce na wielkościach następnych lekcji (`ahead`);
 * w starym formacie planu po 5 słów na lekcję.
 */
export function newLessonsFromPlan(plan: DayPlan | undefined, today: string): number {
  if (!plan) return 0
  if (plan.day === today && plan.newLessons != null) return plan.newLessons
  if (plan.day !== today && plan.ahead) return lessonsWithin(plan.ahead, newLeftToday(plan, today))
  return Math.ceil(newLeftToday(plan, today) / LESSON_NEW)
}

/** Skład następnej lekcji: `fresh` = nowe słowa jej grupy (tematu). */
export function nextLesson(fresh: number, due: number): LessonSize {
  const f = Math.min(LESSON_NEW, fresh)
  return { fresh: f, reviews: Math.min(f ? LESSON_REVIEWS : REVIEW_LESSON, due) }
}

/** Przybliżony czas lekcji: ok. 25 s na nowe słowo (3 kroki), 9 s na powtórkę, 15 s na zadanie utrwalające. */
export function lessonMinutes(fresh: number, reviews: number, practice = 0): number {
  return Math.max(1, Math.round((fresh * 25 + reviews * 9 + practice * 15) / 60))
}

export function reminderText(left: number, inProgress: boolean, streak: number): { title: string; body: string } {
  const serie = streak > 1 ? ` Seria: ${streak} dni.` : ''
  if (left === 0) {
    return {
      title: 'Cel na dziś zrobiony 🎉',
      body: streak > 0 ? `Seria: ${streak} ${plural(streak, 'dzień', 'dni', 'dni')}. Może krótkie ćwiczenie z egzaminu?` : 'Może krótkie ćwiczenie z egzaminu?',
    }
  }
  return {
    title: inProgress ? 'Dokończ lekcję 学习' : 'Czas na chiński 学习',
    body: (left === 1 ? 'Na dziś: 1 lekcja, ok. 3 minuty.' : `Na dziś: ${left} ${plural(left, 'lekcja', 'lekcje', 'lekcji')} po ok. 3 minuty.`) + serie,
  }
}

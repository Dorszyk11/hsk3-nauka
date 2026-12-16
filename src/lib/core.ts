// Logika bez DOM i bez danych słówek: używa jej apka i service worker.
import type { CardRec, ExLog, LogRec, SavedLesson } from './types'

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

/** Wpis w historii ćwiczeń: lekcja zrobiona za wczoraj, żeby uratować serię (idzie do chmury razem z ćwiczeniami). */
export const RESCUE = 'rescue'

/**
 * Dni z nauką. Lekcja zrobiona za wczoraj liczy się tylko do wczoraj: jej oceny (od startu do końca lekcji) nie
 * zaliczają dnia, w którym powstały. Inaczej jedna lekcja co drugi dzień dawałaby pełną serię. `running` = lekcja
 * w toku: gdy jest za wczoraj, jej oceny też jeszcze niczego nie zaliczają.
 */
export function studiedDays(logs: LogRec[], exlog: ExLog[] = [], running?: SavedLesson | null): Set<string> {
  const rescues = exlog.filter((e) => e.kind === RESCUE && e.day)
  const open = running?.rescue?.from ?? Infinity
  const days = new Set<string>()
  for (const l of logs) {
    if (l.t < open && !rescues.some((r) => l.t >= (r.from ?? r.t) && l.t <= r.t)) days.add(dayKey(l.t))
  }
  for (const r of rescues) days.add(r.day!)
  return days
}

/** Ile dni miała seria, którą można dziś uratować: wczoraj bez nauki, a przedwczoraj jeszcze trwała. 0 = nic do ratowania. */
export function lostStreak(days: Set<string>, today: string): number {
  const before = addDays(today, -2)
  return days.has(addDays(today, -1)) || !days.has(before) ? 0 : streakDays(days, before)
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

export function plural(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10
  const n100 = n % 100
  if (n === 1) return one
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few
  return many
}

/**
 * Jedna lekcja dziennie: do 5 nowych słów z jednego tematu i do 15 powtórek. Przy ponad 30 zaległych powtórkach
 * lekcja jest z samych powtórek (do 25). Symulacja całej listy: przy 6 powtórkach zaległości rosły do ok. 600 kart,
 * z tą regułą kolejka nie przekracza ok. 60.
 */
export const LESSON_NEW = 5
export const LESSON_REVIEWS = 15
export const REVIEW_LESSON = 25
export const REVIEW_BACKLOG = 30

/** Zadania utrwalające na koniec lekcji: 2, a krótsza lekcja (koniec tematu) dostaje tyle więcej, ile brakuje słów. */
export function practiceCount(fresh: number): number {
  return fresh > 0 ? 2 + Math.max(0, LESSON_NEW - fresh) : 0
}

export interface LessonSize {
  fresh: number
  reviews: number
}

/** Czy lekcja w toku jest z dzisiejszego dnia nauki (wczorajsza przepada). */
export function inProgress(l: SavedLesson | null | undefined, today: string): l is SavedLesson {
  return !!l && l.day === today && l.queue.length > 0
}

/** Skład następnej lekcji: `fresh` = nowe słowa jej grupy (tematu), `due` = powtórki na dziś. */
export function nextLesson(fresh: number, due: number): LessonSize {
  const f = due > REVIEW_BACKLOG ? 0 : Math.min(LESSON_NEW, fresh)
  return { fresh: f, reviews: Math.min(f ? LESSON_REVIEWS : REVIEW_LESSON, due) }
}

/**
 * Ile lekcji zostało do celu dnia: 1 albo 0 (już zrobiona albo nie ma czego się uczyć). `running` = lekcja w toku.
 * Lekcja za wczoraj i dodatkowe lekcje nie zmieniają celu.
 */
export function lessonLeft(done: number, running: boolean, fresh: number, due: number): 0 | 1 {
  return done > 0 || (!running && fresh + due === 0) ? 0 : 1
}

/** Przybliżony czas lekcji: ok. 25 s na nowe słowo (3 kroki), 9 s na powtórkę, 15 s na zadanie utrwalające. */
export function lessonMinutes(fresh: number, reviews: number, practice = 0): number {
  return Math.max(1, Math.round((fresh * 25 + reviews * 9 + practice * 15) / 60))
}

/** „1 dnia”, „4 dni”: po słowie „seria”. */
export const daysOf = (n: number) => `${n} ${n === 1 ? 'dnia' : 'dni'}`

/** `lost` = długość serii, którą można dziś uratować wczorajszą lekcją. */
export function reminderText(left: number, running: boolean, streak: number, lost = 0): { title: string; body: string } {
  if (left === 0) {
    const serie = streak > 0 ? `Seria: ${streak} ${plural(streak, 'dzień', 'dni', 'dni')}. ` : ''
    return {
      title: 'Cel na dziś zrobiony 🎉',
      body: lost > 0 ? `Zrób jeszcze wczorajszą lekcję, a uratujesz serię ${daysOf(lost)}.` : `${serie}Może krótkie ćwiczenie z egzaminu?`,
    }
  }
  const serie = lost > 0 ? ` Zrób też wczorajszą, a uratujesz serię ${daysOf(lost)}.` : streak > 1 ? ` Seria: ${streak} dni.` : ''
  return {
    title: running ? 'Dokończ lekcję 学习' : 'Czas na chiński 学习',
    body: `Na dziś: 1 lekcja, ok. 5 minut.${serie}`,
  }
}

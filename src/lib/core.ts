// Logika bez DOM i bez danych słówek: używa jej apka i service worker.
import type { CardRec, DayPlan } from './types'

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

export function reminderText(due: number, fresh: number, streak: number): { title: string; body: string } {
  if (due + fresh === 0) {
    return {
      title: 'Wszystko powtórzone 🎉',
      body: streak > 0 ? `Seria: ${streak} ${plural(streak, 'dzień', 'dni', 'dni')}. Może krótkie ćwiczenie z egzaminu?` : 'Może krótkie ćwiczenie z egzaminu?',
    }
  }
  const parts: string[] = []
  if (due > 0) parts.push(`${due} ${plural(due, 'powtórka', 'powtórki', 'powtórek')}`)
  if (fresh > 0) parts.push(`${fresh} ${plural(fresh, 'nowe słowo', 'nowe słowa', 'nowych słów')}`)
  return {
    title: 'Czas na chiński 学习',
    body: `Na dziś: ${parts.join(' i ')}.` + (streak > 1 ? ` Seria: ${streak} dni.` : ''),
  }
}

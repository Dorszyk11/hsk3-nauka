import { dueKeys, endOfStudyDay, reverseWaits } from './core'
import { STEP_GAP } from './learn'
import type { CardRec, QItem, Step } from './types'

export type { QItem } from './types'

/** Słowo „w nauce”: jeszcze nie w powtórkach albo z odstępem krótszym niż tydzień. */
export const YOUNG_DAYS = 7

export function isYoung(rec: CardRec): boolean {
  return rec.state !== 2 || rec.scheduled_days < YOUNG_DAYS
}

/**
 * Jak wraca powtórka: słowo w nauce jako ćwiczenie oceniane przez apkę (po „Nie wiem” łatwiejszy wybór z 4,
 * inaczej kafelki; karta w drugą stronę zawsze kafelki), dobrze znane jako fiszka. Tryb geniusz: zawsze wpisywanie.
 */
export function reviewStep(rec: CardRec, dir: 'r' | 'p', genius: boolean): Step {
  if (genius || !isYoung(rec)) return 'review'
  if (dir === 'p') return 'build'
  return rec.scheduled_days <= 1 ? 'choice' : 'build'
}

/** Jednostki paska lekcji: nowe słowo = 3 kroki, powtórka = 1. */
export function lessonUnits(queue: QItem[]): number {
  return queue.reduce((a, q) => a + (q.isNew ? 3 : 1), 0)
}

export function parseKey(key: string): { wordId: number; dir: 'r' | 'p' } {
  return key.endsWith('p') ? { wordId: Number(key.slice(0, -1)), dir: 'p' } : { wordId: Number(key), dir: 'r' }
}

/**
 * Kolejka lekcji: powtórki z terminem przed końcem dnia nauki (od najstarszych), co czwarta pozycja to nowe słowo
 * (krok „poznanie”). `vary` wybiera zadanie dla powtórki (np. ułóż zdanie zamiast fiszki), `extra` (zadania
 * utrwalające) idzie na koniec.
 * W trybie geniusz karta w drugą stronę (`12p`) czeka, gdy słowo `12` jest dziś w powtórkach
 * albo było dziś powtarzane: obie pytają wtedy o to samo.
 */
export function buildQueue(
  cards: Record<string, CardRec>,
  newIds: number[],
  now: number,
  opts: { genius?: boolean; maxReviews?: number; vary?: (q: QItem) => Step; extra?: QItem[] } = {},
): QItem[] {
  let keys = dueKeys(cards, endOfStudyDay(now) - 1)
  if (opts.genius) keys = keys.filter((k) => !reverseWaits(cards, k, now))
  const due: QItem[] = keys.slice(0, opts.maxReviews ?? 400).map((key) => {
    const { wordId, dir } = parseKey(key)
    const q: QItem = { key, wordId, dir, isNew: false, step: reviewStep(cards[key], dir, !!opts.genius), miss: 0 }
    return opts.vary ? { ...q, step: opts.vary(q) } : q
  })
  const fresh: QItem[] = newIds.map((id) => ({ key: String(id), wordId: id, dir: 'r', isNew: true, step: 'intro', miss: 0 }))
  const out: QItem[] = []
  let i = 0
  let j = 0
  while (i < due.length || j < fresh.length) {
    for (let c = 0; c < 3 && i < due.length; c++) out.push(due[i++])
    if (j < fresh.length) out.push(fresh[j++])
  }
  return opts.extra ? [...out, ...opts.extra] : out
}

/** Następny krok (albo powtórka kroku po pomyłce) wraca kilka pozycji dalej, przy krótkiej kolejce na koniec. */
export function scheduleStep(rest: QItem[], item: QItem, step: Step, gap = STEP_GAP): QItem[] {
  const next = rest.slice()
  // gdy za wstawionym krokiem zostałaby jedna pozycja, idzie na koniec: inaczej ostatnie słowo partii
  // (np. piąte z „dodatkowych 5”) przeszłoby wszystkie kroki pod rząd
  const pos = next.length === gap + 1 ? next.length : Math.min(next.length, gap)
  next.splice(pos, 0, { ...item, step })
  return next
}

/**
 * Ocena FSRS powtórki zrobionej jako zadanie (pierwsza odpowiedź): dobrze = Dobrze, z podpowiedzią = Trudne.
 * Źle przy zadaniu o samym słowie = Nie wiem; przy „ułóż zdanie” i „co znaczy to zdanie” = Trudne, bo pomyłka
 * może dotyczyć szyku albo innych słów zdania, a nie zapomnianego słowa.
 */
export function reviewRating(step: Step, ok: boolean, hinted: boolean): 1 | 2 | 3 {
  if (ok) return hinted ? 2 : 3
  return step === 'order' || step === 'meaning' ? 2 : 1
}

/** Powrót po złej odpowiedzi na powtórkę: wybór z 4 (汉字 → znaczenie), w drugą stronę kafelki, w trybie geniusz wpisywanie. */
export function relearnStep(item: QItem, genius: boolean): Step {
  return genius || item.dir === 'p' ? 'build' : 'choice'
}

/**
 * Lekcja tylko ze słowami z danych (np. karta słowa usuniętego z listy albo uszkodzony zapis): pomija takie zadania,
 * a w parach zostawia znane słowa; pary z mniej niż 2 słowami znikają.
 */
export function dropUnknown(queue: QItem[], has: (id: number) => boolean): QItem[] {
  const out: QItem[] = []
  for (const q of queue) {
    if (!has(q.wordId)) continue
    if (!q.ids) {
      out.push(q)
      continue
    }
    const ids = q.ids.filter(has)
    if (ids.length >= 2) out.push(ids.length === q.ids.length ? q : { ...q, ids })
  }
  return out
}

/**
 * Wznowiona lekcja: pomija pozycje nieaktualne od zapisu (np. zmienione na innym urządzeniu): nowe słowo, które ma
 * już kartę, i powtórkę bez oceny, której nie ma już na dziś. Powroty po ocenie i zadania utrwalające zostają.
 */
export function freshenQueue(queue: QItem[], cards: Record<string, CardRec>, now: number): QItem[] {
  const end = endOfStudyDay(now)
  return queue.filter((q) => {
    if (q.practice) return true
    const c = cards[q.key]
    if (q.isNew) return !c
    if (q.rated) return true
    return !!c && c.due < end
  })
}

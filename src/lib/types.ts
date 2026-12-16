export type Lang = 'pl' | 'en'
export type Level = 1 | 2 | 3
export type Tier = 'A' | 'B' | 'C' | 'S'

/** Tekst chiński podzielony na słowa, z pinyinem dla każdego słowa. */
export interface Seg {
  t: string[]
  py: string[]
}

export interface Example extends Seg {
  pl: string
  en: string
}

/** Temat lekcji (albo jego część). */
export interface Topic {
  id: string
  pl: string
  en: string
  words: number[]
}

export interface Word {
  id: number
  h: string
  p: string
  pl: string
  en: string
  l: Level
  t: Tier
  ex?: Example
}

export interface GrammarPoint {
  id: string
  zh: string
  pattern: string
  pl: { title: string; explain: string }
  en: { title: string; explain: string }
  examples: Example[]
  quiz: Example[]
}

export interface MatchItem {
  a: Seg
  b: Seg
  pl: { a: string; b: string }
  en: { a: string; b: string }
}

export interface PassageQ {
  q: Seg
  opts: Seg[]
  answer: number
  pl: string
  en: string
}

export interface Passage {
  zh: Seg
  pl: string
  en: string
  qs: PassageQ[]
}

export interface ExamData {
  match: MatchItem[]
  passages: Passage[]
}

export interface Radical {
  c: string
  name: string
  pos: { pl: string; en: string }
  meaning: { pl: string; en: string }
  examples: { h: string; p: string; pl: string; en: string }[]
}

/** Stan karty FSRS zapisany w IndexedDB (daty jako ms). */
export interface CardRec {
  due: number
  stability: number
  difficulty: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: 0 | 1 | 2 | 3
  last_review?: number
}

/** Wpis historii powtórek. */
export interface LogRec {
  t: number // kiedy
  k: string // klucz karty
  r: 1 | 2 | 3 | 4 // ocena
  s: 0 | 1 | 2 | 3 // stan przed oceną
  i: number // odstęp po ocenie (dni, może być ułamkiem)
  tr?: 1 // ocena z szybkiego przeglądu HSK 1–2
}

export interface ExLog {
  t: number
  kind: string
  ok: number
  n: number
  /** Lekcja za wczoraj (kind „rescue”): dzień, który zalicza, i start lekcji (`t` = koniec). */
  day?: string
  from?: number
}

export interface Report {
  t: number
  ref: string
  text: string
  note: string
}

export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  lang: Lang
  examDate: string | null
  production: boolean
  /** Każda fiszka: znaczenie → wpisz znaki chińską klawiaturą. */
  genius: boolean
  autoSpeak: boolean
  pinyinOpen: boolean
  theme: Theme
  speechRate: number
}

/** Zapisywane przez apkę, czytane przez service worker przy powiadomieniu. */
export interface DayPlan {
  /** Ile nowych słów czeka w kolejce. Starszy zapis planu (dzienny limit słów) nie ma tego pola. */
  words?: number
}

/** Rodzaj karty w lekcji: kroki nowego słowa (poznanie, wybór z 4, kafelki) albo powtórka (fiszka / wpisywanie). */
/**
 * Zadanie w lekcji. Nowe słowo: intro → choice → build. Powtórka: review (fiszka / wpisywanie), choice, build albo
 * pinyin (wybierz pinyin), gap (uzupełnij zdanie), order (ułóż zdanie), meaning (co znaczy to zdanie).
 * Zadanie utrwalające: pairs (dopasuj pary) i te same zadania ze zdaniem.
 */
export type Step = 'intro' | 'choice' | 'build' | 'review' | 'pinyin' | 'gap' | 'order' | 'meaning' | 'pairs'

/** Pozycja kolejki lekcji. */
export interface QItem {
  key: string
  wordId: number
  dir: 'r' | 'p'
  /** Słowo jeszcze bez karty FSRS (kroki poznanie / wybór / kafelki). */
  isNew: boolean
  step: Step
  /** Pomyłki w krokach tego słowa w tej lekcji. */
  miss: number
  /** Użyta podpowiedź (pinyin) przy wpisywaniu. */
  hinted?: boolean
  /** Powtórka już oceniona w FSRS: wraca po złej odpowiedzi, aż będzie dobra, bez ponownej oceny. */
  rated?: boolean
  /** Zadanie utrwalające ze słowem z wcześniej: bez oceny FSRS, klucz zaczyna się od „x”. */
  practice?: boolean
  /** Słowa zadania „dopasuj pary”. */
  ids?: number[]
}

export interface LessonStats {
  reviews: number
  fresh: number
  ok: number
}

/** Lekcja w toku, zapisana na urządzeniu po każdej karcie. */
export interface SavedLesson {
  /** Dzień nauki (od 4:00), w którym lekcja powstała: następnego dnia przepada. */
  day: string
  queue: QItem[]
  /** Jednostki paska: nowe słowo = 3 kroki, powtórka = 1. */
  goal: number
  units: number
  stats: LessonStats
  /** Nowe słowa zaliczone w tej lekcji (ekran końca). */
  learned: number[]
  /** Grupa nowych słów lekcji: id tematu albo „prio” (słowa „ucz teraz”). Starsze zapisy jej nie mają. */
  topic?: string
  /** Lekcja za wczoraj (ratowanie serii): dzień, który zaliczy, i kiedy się zaczęła. */
  rescue?: { day: string; from: number }
}

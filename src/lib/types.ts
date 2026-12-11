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
  newMode: 'auto' | 'manual'
  newPerDay: number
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
  day: string
  perDay: number
  introduced: number
}

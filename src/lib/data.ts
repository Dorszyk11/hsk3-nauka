import wordsJson from '../data/words.json'
import grammarJson from '../data/grammar.json'
import examJson from '../data/exam.json'
import radicalsJson from '../data/radicals.json'
import type { ExamData, GrammarPoint, Radical, Word } from './types'

export const WORDS = wordsJson as unknown as Word[]
export const GRAMMAR = grammarJson as unknown as GrammarPoint[]
export const EXAM = examJson as unknown as ExamData
export const RADICALS = radicalsJson as unknown as Radical[]

export const WORD_BY_ID = new Map(WORDS.map((w) => [w.id, w]))

export function wordOf(id: number): Word {
  const w = WORD_BY_ID.get(id)
  if (!w) throw new Error(`Brak słowa ${id}`)
  return w
}

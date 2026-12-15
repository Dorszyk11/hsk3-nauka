import topicsJson from '../data/topics.json'
import type { Topic } from './types'

/** Tematy lekcji w kolejności nauki (większe podzielone na części do 20 słów). */
export const TOPICS = topicsJson as Topic[]

export const TOPIC_OF = new Map<number, Topic>(TOPICS.flatMap((t) => t.words.map((id) => [id, t] as [number, Topic])))

/** Kolejność nowych słów: tematy po kolei, w temacie HSK 1–2 przed HSK 3. */
export const TOPIC_ORDER: number[] = TOPICS.flatMap((t) => t.words)

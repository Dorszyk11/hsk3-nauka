import { describe, expect, it } from 'vitest'
import { TOPICS, TOPIC_OF, TOPIC_ORDER } from '../../src/lib/topics'
import { WORDS } from '../../src/lib/data'
import taxonomy from '../../scripts/topics-taxonomy.json'

describe('tematy', () => {
  it('każde słowo jest w dokładnie jednym temacie', () => {
    const all = TOPICS.flatMap((t) => t.words)
    expect(all.length).toBe(WORDS.length)
    expect(new Set(all).size).toBe(WORDS.length)
    for (const w of WORDS) expect(TOPIC_OF.get(w.id)).toBeDefined()
  })
  it('części mają od 1 do 20 słów, a w temacie HSK 1–2 idzie przed HSK 3', () => {
    const level = new Map(WORDS.map((w) => [w.id, w.l]))
    const base = (id: string) => id.replace(/-\d+$/, '')
    let prev: { base: string; level: number } | null = null
    for (const t of TOPICS) {
      expect(t.words.length).toBeGreaterThan(0)
      expect(t.words.length).toBeLessThanOrEqual(20)
      for (const id of t.words) {
        const l = level.get(id)!
        if (prev && prev.base === base(t.id)) expect(l).toBeGreaterThanOrEqual(prev.level)
        prev = { base: base(t.id), level: l }
      }
    }
  })
  it('tematy idą w kolejności z listy, części jedna po drugiej, z nazwą części', () => {
    const bases = [...new Set(TOPICS.map((t) => t.id.replace(/-\d+$/, '')))]
    expect(bases).toEqual(taxonomy.map((t) => t.id))
    const szkola = TOPICS.filter((t) => t.id.startsWith('szkola'))
    expect(szkola.map((t) => t.pl)).toEqual(['Szkoła (1)', 'Szkoła (2)', 'Szkoła (3)'])
    expect(TOPICS.find((t) => t.id === 'pogoda')!.pl).toBe('Pogoda i pory roku')
  })
  it('kolejność nauki to słowa tematów jeden po drugim', () => {
    expect(TOPIC_ORDER).toEqual(TOPICS.flatMap((t) => t.words))
  })
})

import { describe, expect, it } from 'vitest'
import { accuracy, forecast, history, perDayCounts, streak } from '../../src/lib/stats'
import type { CardRec, LogRec } from '../../src/lib/types'

const at = (s: string) => new Date(s).getTime()
const log = (t: string, k: string, r: LogRec['r'], s: LogRec['s'], i: number, tr?: 1): LogRec => ({ t: at(t), k, r, s, i, ...(tr ? { tr } : {}) })

const LOGS: LogRec[] = [
  log('2026-12-09T10:00:00', '1', 3, 0, 0.01),
  log('2026-12-09T10:05:00', '1', 3, 1, 2),
  log('2026-12-10T09:00:00', '2', 4, 0, 25, 1),
  log('2026-12-11T08:00:00', '1', 1, 2, 0.01),
  log('2026-12-11T08:10:00', '1', 3, 3, 30),
]

describe('statystyki', () => {
  it('liczy karty dzień po dniu, przegląd jako powtórki', () => {
    const d = perDayCounts(LOGS, '2026-12-11', 3)
    expect(d).toEqual([
      { day: '2026-12-09', reviews: 1, fresh: 1 },
      { day: '2026-12-10', reviews: 1, fresh: 0 },
      { day: '2026-12-11', reviews: 2, fresh: 0 },
    ])
  })
  it('seria trzech dni', () => {
    expect(streak(LOGS, '2026-12-11')).toBe(3)
    expect(streak(LOGS, '2026-12-13')).toBe(0)
  })
  it('trafność pomija pierwsze pokazy i przegląd', () => {
    expect(accuracy(LOGS)).toEqual({ ok: 2, n: 3 })
  })
  it('prognoza wrzuca zaległe na dziś', () => {
    const now = at('2026-12-11T10:00:00')
    const c = (due: string): CardRec => ({ due: at(due), stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 })
    const f = forecast({ a: c('2026-12-01T00:00:00'), b: c('2026-12-11T20:00:00'), d: c('2026-12-12T10:00:00'), e: c('2026-12-30T10:00:00') }, now, 3)
    expect(f).toEqual([2, 1, 0])
  })
  it('historia: poznane i utrwalone na koniec dnia', () => {
    const h = history(LOGS, '2026-12-11', 3)
    expect(h).toEqual([
      { day: '2026-12-09', known: 1, mastered: 0 },
      { day: '2026-12-10', known: 2, mastered: 1 },
      { day: '2026-12-11', known: 2, mastered: 2 },
    ])
  })
})

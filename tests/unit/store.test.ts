import { describe, expect, it } from 'vitest'
import { cards, isSnapshot, loadAll, logs, persist, restore, settings, snapshot } from '../../src/lib/store'
import { DAY_MS, endOfStudyDay } from '../../src/lib/core'
import { rateCard, triageMark, undoRate, undoTriage } from '../../src/lib/actions'

describe('zapis w IndexedDB', () => {
  it('ocena zapisuje kartę i historię, a po ponownym wczytaniu są na miejscu', async () => {
    rateCard('501', 3, new Date('2026-12-11T10:00:00').getTime())
    await persist('cards', 'logs', 'settings')
    cards.value = {}
    logs.value = []
    await loadAll()
    expect(cards.value['501']).toBeTruthy()
    expect(logs.value.length).toBe(1)
  })
  it('cofnięcie oceny przywraca stan', () => {
    const before = cards.value['501']
    const { undo } = rateCard('501', 1)
    undoRate(undo)
    expect(cards.value['501']).toEqual(before)
    expect(logs.value.length).toBe(1)
  })
  it('fiszki w drugą stronę: karta „p” powstaje przy przejściu do powtórek, ale nie w trybie geniusz', () => {
    const at = new Date('2026-12-11T10:00:00').getTime()
    const review = { due: at, stability: 10, difficulty: 5, scheduled_days: 10, learning_steps: 0, reps: 3, lapses: 0, state: 2 as const, last_review: at - 10 * 86_400_000 }
    const before = settings.value
    cards.value = { ...cards.value, '600': review, '601': review }
    settings.value = { ...before, production: true, genius: false }
    rateCard('600', 3, at)
    expect(cards.value['600p'].due).toBe(endOfStudyDay(at))
    settings.value = { ...before, production: true, genius: true }
    rateCard('601', 3, at)
    expect(cards.value['601p']).toBeUndefined()
    settings.value = before
  })
  it('nowe słowo po pierwszej ocenie wraca następnego dnia nauki (4:00), kolejna ocena bez przycinania', () => {
    const at = new Date('2026-12-11T15:00:00').getTime()
    rateCard('700', 3, at)
    expect(cards.value['700'].due).toBe(endOfStudyDay(at))
    const later = endOfStudyDay(at) + 3_600_000
    expect(rateCard('700', 3, later).rec.due - later).toBeGreaterThan(DAY_MS)
  })
  it('przegląd „znam” tworzy kartę w powtórkach, cofnięcie ją usuwa', () => {
    const u = triageMark(7, true)
    expect(cards.value['7'].state).toBe(2)
    undoTriage(u)
    expect(cards.value['7']).toBeUndefined()
  })
  it('kopia zapasowa: eksport i import', async () => {
    const snap = JSON.parse(JSON.stringify(snapshot()))
    expect(isSnapshot(snap)).toBe(true)
    expect(isSnapshot({ foo: 1 })).toBe(false)
    cards.value = {}
    settings.value = { ...settings.value, lang: 'en' }
    await restore(snap)
    expect(cards.value['501']).toBeTruthy()
    expect(settings.value.lang).toBe('pl')
  })
})

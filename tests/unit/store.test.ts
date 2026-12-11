import { describe, expect, it } from 'vitest'
import { cards, isSnapshot, loadAll, logs, persist, restore, settings, snapshot } from '../../src/lib/store'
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

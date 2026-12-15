import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ALL_L12_UNKNOWN, clippedText, dueCard, lessonUnits, noHorizontalScroll, open, playStep, seed, shot, stepKey, type Known } from './helpers'

const DATA: { id: number; h: string; p: string; pl: string; ex?: { t: string[]; pl: string } }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const word = (id: number | string) => DATA.find((w) => w.id === Number(id))!

/** Dzień nauki (od 4:00) jak w apce. */
function dayKey(ts = Date.now()) {
  const d = new Date(ts - 4 * 3_600_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const item = (n: number, wordId: number, step: string, extra: Record<string, unknown> = {}) => ({
  key: `x${n}:${wordId}`,
  wordId,
  dir: 'r',
  isNew: false,
  step,
  miss: 0,
  practice: true,
  ...extra,
})

/** Lekcja w toku z pięcioma nowymi zadaniami (słowa HSK 1 ze zdaniami tylko z HSK 1–2). */
const LESSON = () => ({
  day: dayKey(),
  queue: [
    item(0, 17, 'pinyin'),
    item(1, 19, 'gap'),
    item(2, 3, 'order'),
    item(3, 16, 'meaning'),
    item(4, 2, 'pairs', { ids: [2, 9, 10, 12, 20] }),
  ],
  goal: 5,
  units: 0,
  stats: { reviews: 0, fresh: 0, ok: 0 },
  learned: [],
})

async function start(page: Page, theme?: 'light' | 'dark') {
  const errors = await open(page, '#/today', { theme })
  await seed(page, { settings: { lang: 'pl', autoSpeak: false }, lesson: LESSON() })
  await page.goto('#/study')
  await expect(page.locator('.step-card').first()).toBeVisible()
  return errors
}

const card = (page: Page) => page.locator('.step-card').first()

/** Zła odpowiedź na bieżące zadanie; zostawia ekran z poprawną odpowiedzią przed „Dalej”. */
async function answerWrong(page: Page, step: string, id: string) {
  const w = word(id)
  if (step === 'pinyin') {
    const g = page.getByRole('group', { name: 'Jak to się czyta?' })
    await expect(g.getByRole('button')).toHaveCount(4)
    await g.getByRole('button').filter({ hasNotText: new RegExp(`^${w.p}$`) }).first().click()
    await expect(g.locator('.choice.bad')).toHaveCount(1)
    await expect(g.locator('.choice.ok')).toHaveText(w.p)
  } else if (step === 'gap') {
    const g = page.getByRole('group', { name: 'Które słowo pasuje?' })
    await expect(g.getByRole('button')).toHaveCount(4)
    await g.getByRole('button').filter({ hasNotText: new RegExp(`^${w.h}$`) }).first().click()
    await expect(card(page).locator('.gap.filled-bad')).toBeVisible()
    await expect(card(page).locator('.drill-fix')).toContainText(w.h)
  } else if (step === 'meaning') {
    const g = page.getByRole('group', { name: 'Co znaczy to zdanie?' })
    await expect(g.getByRole('button')).toHaveCount(3)
    await g.getByRole('button').filter({ hasNotText: w.ex!.pl }).first().click()
    await expect(g.locator('.choice.ok')).toHaveText(w.ex!.pl)
  } else if (step === 'order') {
    await expect(card(page).locator('.drill-prompt')).toHaveText(w.ex!.pl)
    const toks = w.ex!.t.filter((t) => !/^[，。？！]$/.test(t)).reverse()
    const tiles = page.getByLabel('Wyrazy do ułożenia')
    for (const t of toks) await tiles.getByRole('button', { name: t, exact: true, disabled: false }).first().click()
    await page.getByRole('button', { name: 'Sprawdź' }).click()
    await expect(page.locator('.answer-line.bad')).toBeVisible()
    await expect(card(page).locator('.drill-fix')).toContainText('Poprawnie')
  } else throw new Error(step)
}

test('nowe zadania: pinyin, luka, ułóż zdanie, znaczenie zdania, pary; zła odpowiedź wraca do skutku @small', async ({ page }, info) => {
  const tag = info.project.name
  const errors = await start(page, tag === 'iphone-se' ? 'dark' : 'light')
  await expect(page.locator('.lesson-bar')).toHaveAttribute('aria-valuemax', '5')
  const seen = new Map<string, number>()
  const known: Known = new Map()
  for (let i = 0; i < 20 && (await page.locator('.step-card').count()); i++) {
    const c = card(page)
    const step = (await c.getAttribute('data-step'))!
    const id = (await c.getAttribute('data-word-id'))!
    const n = (seen.get(step) ?? 0) + 1
    seen.set(step, n)
    await expect(c.locator('.tag', { hasText: 'utrwalenie' })).toBeVisible()
    if (n === 1) {
      await shot(page, `drill-${step}-${tag}`)
      await noHorizontalScroll(page)
      expect(await clippedText(page)).toEqual([])
    }
    if (step === 'pairs') {
      // zła para miga na czerwono i znika, dobre pary gasną; po ostatniej lekcja idzie dalej
      const ids = await c.locator('.pairs .col').first().locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-id')!))
      const left = c.locator('.pairs .col').nth(0)
      const right = c.locator('.pairs .col').nth(1)
      await left.locator(`button[data-id="${ids[0]}"]`).click()
      await expect(left.locator('.choice.sel')).toHaveCount(1)
      await right.locator(`button[data-id="${ids[1]}"]`).click()
      await expect(c.locator('.choice.bad')).toHaveCount(2)
      await shot(page, `drill-pairs-wrong-${tag}`)
      await expect(c.locator('.choice.bad')).toHaveCount(0)
      await left.locator(`button[data-id="${ids[0]}"]`).click()
      await right.locator(`button[data-id="${ids[0]}"]`).click()
      await expect(c.locator('.choice.done')).toHaveCount(2)
      await shot(page, `drill-pairs-one-${tag}`)
      for (const pid of ids.slice(1)) {
        await left.locator(`button[data-id="${pid}"]`).click()
        await right.locator(`button[data-id="${pid}"]`).click()
      }
      await expect.poll(() => stepKey(page)).not.toBe(`pairs:${id}`)
      continue
    }
    if (n === 1) {
      const units = await lessonUnits(page)
      await answerWrong(page, step, id)
      await shot(page, `drill-${step}-wrong-${tag}`)
      await page.getByRole('button', { name: 'Dalej', exact: true }).click()
      await expect.poll(() => stepKey(page)).not.toBe(`${step}:${id}`)
      expect(await lessonUnits(page)).toBe(units)
      continue
    }
    await playStep(page, known)
  }
  expect(Object.fromEntries(seen)).toEqual({ pinyin: 2, gap: 2, order: 2, meaning: 2, pairs: 1 })
  await expect(page.getByRole('heading', { name: /zrobiona$/ })).toBeVisible()
  // zadania utrwalające nie zmieniają powtórek
  const cards = await page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const req = indexedDB.open('hsk3-nauka')
        req.onsuccess = () => {
          const g = req.result.transaction('kv').objectStore('kv').get('cards')
          g.onsuccess = () => resolve(g.result ?? {})
        }
      }),
  )
  expect(cards).toEqual({})
  expect(errors).toEqual([])
})

test('dobra odpowiedź przechodzi sama; cofnięcie wraca do zadania; zła kolejność „też poprawna” zalicza', async ({ page }) => {
  const errors = await start(page)
  const c = card(page)
  await expect(c).toHaveAttribute('data-step', 'pinyin')
  // znaczenie widać od razu: rozstrzyga znaki o kilku wymowach (好 hǎo / hào)
  await expect(c.locator('.drill-meaning')).toHaveText(word(17).pl)
  await page.getByRole('group', { name: 'Jak to się czyta?' }).getByRole('button', { name: word(17).p, exact: true }).click()
  await expect(c).toHaveAttribute('data-step', 'gap')
  expect(await lessonUnits(page)).toBe(1)
  await page.getByRole('button', { name: 'Cofnij ostatnią odpowiedź' }).click()
  await expect(c).toHaveAttribute('data-step', 'pinyin')
  await expect(c).toHaveAttribute('data-word-id', '17')
  expect(await lessonUnits(page)).toBe(0)
  const known: Known = new Map()
  await playStep(page, known)
  await playStep(page, known)
  // ułóż zdanie: inna kolejność uznana za poprawną liczy się jak dobra odpowiedź
  await expect(c).toHaveAttribute('data-step', 'order')
  await answerWrong(page, 'order', '3')
  await page.getByRole('button', { name: 'Moja wersja też jest poprawna' }).click()
  await expect(c).toHaveAttribute('data-step', 'meaning')
  expect(await lessonUnits(page)).toBe(3)
  expect(errors).toEqual([])
})

test('lekcja z nowymi zadaniami wraca po przeładowaniu: to samo zadanie i pasek', async ({ page }) => {
  const errors = await start(page)
  const known: Known = new Map()
  await playStep(page, known)
  await playStep(page, known)
  const here = await stepKey(page)
  expect(here).toBe('order:3')
  await page.reload()
  await expect(card(page)).toHaveAttribute('data-step', 'order')
  expect(await stepKey(page)).toBe(here)
  expect(await lessonUnits(page)).toBe(2)
  // przez ekran „Dziś”: ta sama lekcja
  await page.goto('#/today')
  await page.getByRole('button', { name: 'Dokończ lekcję 1' }).click()
  expect(await stepKey(page)).toBe(here)
  expect(await lessonUnits(page)).toBe(2)
  // pary po przeładowaniu: te same słowa
  await playStep(page, known)
  await playStep(page, known)
  await expect(card(page)).toHaveAttribute('data-step', 'pairs')
  const ids = (await card(page).locator('.pairs .col').first().locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-id')!))).sort()
  expect(ids).toEqual(['10', '12', '2', '20', '9'])
  expect(errors).toEqual([])
})

test('prawdziwa lekcja: temat, powtórki jako różne zadania i utrwalenie słów z wcześniej na końcu', async ({ page }) => {
  const errors = await open(page)
  const later = { ...dueCard(), due: Date.now() + 5 * 86_400_000 }
  const learned = [2, 3, 9, 10, 12, 16, 17, 18, 19, 20]
  await seed(page, {
    settings: { newMode: 'manual', newPerDay: 10, lang: 'pl', autoSpeak: false },
    triage: ALL_L12_UNKNOWN,
    cards: Object.fromEntries(learned.map((id) => [String(id), later])),
  })
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  const known: Known = new Map()
  const steps: string[] = []
  let practice = 0
  for (let i = 0; i < 60 && (await page.locator('.step-card, .flash').count()); i++) {
    const c = page.locator('.step-card').first()
    if ((await c.count()) && (await c.locator('.tag', { hasText: 'utrwalenie' }).count())) practice++
    steps.push((await playStep(page, known)).step)
  }
  await expect(page.getByRole('heading', { name: 'Lekcja 1 z 3 zrobiona' })).toBeVisible()
  // 4 nowe słowa → 3 zadania utrwalające: najpierw pary, potem zdania
  expect(practice).toBe(3)
  expect(steps.slice(-3)[0]).toBe('pairs')
  expect(steps.filter((s) => s === 'intro')).toHaveLength(4)
  expect(errors).toEqual([])
})

test('drobiazgi: zadanie zastępcze ma znacznik „utrwalenie”; słowa spoza listy nie psują lekcji', async ({ page }) => {
  const errors = await open(page)
  // 一起: bez zadania pinyin (zmiana tonu 一), więc wybór z 4; pary z nieistniejącymi słowami znikają; karta 99999 też
  await seed(page, {
    settings: { lang: 'pl', autoSpeak: false, newMode: 'manual', newPerDay: 0 },
    cards: { '99999': dueCard() },
    lesson: { ...LESSON(), queue: [item(0, 2, 'pairs', { ids: [99998, 99999] }), item(1, 473, 'pinyin'), item(2, 17, 'pinyin')], goal: 3 },
  })
  await page.goto('#/study')
  const c = card(page)
  await expect(c).toHaveAttribute('data-step', 'choice')
  await expect(c).toHaveAttribute('data-word-id', '473')
  await expect(c.locator('.tag', { hasText: 'utrwalenie' })).toBeVisible()
  await expect(c.locator('.tag', { hasText: 'powtórka' })).toHaveCount(0)
  const known: Known = new Map()
  await playStep(page, known)
  await playStep(page, known)
  await expect(page.getByRole('heading', { name: /zrobiona$/ })).toBeVisible()
  // nowa lekcja z samą kartą spoza listy: nic do zrobienia, bez błędu
  await page.goto('#/today')
  await page.goto('#/study')
  await expect(page.locator('main').first()).toBeVisible()
  expect(errors).toEqual([])
})

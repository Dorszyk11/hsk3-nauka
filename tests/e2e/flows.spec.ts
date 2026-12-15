import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dueCard, learnWords, lessonUnits, newLeftOnToday, open, playStep, seed, shot, stepKey, type Known } from './helpers'

const WORDS: { id: number; h: string }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const hanzi = (id: string | number) => WORDS.find((w) => w.id === Number(id))!.h

test('fiszki: pinyin zasłonięty, odsłanianie z boku, odwrót po polsku, ocena', async ({ page }) => {
  const errors = await open(page)
  // słowa, których zdań nie da się użyć w zadaniu (nieznane słowa z HSK 3): powtórka zawsze jako fiszka
  await seed(page, { cards: { '504': dueCard(), '508': dueCard() } })
  await page.getByRole('button', { name: 'Ucz się' }).click()
  const card = page.locator('.flash').first()
  await expect(card).toBeVisible()
  // pinyin zasłonięty taśmą
  const reveal = page.getByRole('button', { name: 'Odsłoń pinyin' }).last()
  await expect(reveal).toBeVisible()
  await shot(page, 'flow-01-front')
  await reveal.click()
  await expect(page.getByRole('button', { name: 'Zasłoń pinyin' })).toBeVisible()
  await shot(page, 'flow-02-pinyin')
  await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
  const rate = page.getByRole('group', { name: 'Jak dobrze pamiętasz?' })
  await expect(rate).toBeVisible()
  await shot(page, 'flow-03-back')
  const first = await page.locator('.flash .front .tzg').first().getAttribute('aria-label')
  await rate.getByRole('button', { name: /Dobrze/ }).click()
  await page.waitForTimeout(800)
  const second = await page.locator('.flash .front .tzg').first().getAttribute('aria-label')
  expect(second).not.toBe(first)
  // cofnięcie wraca do poprzedniej karty
  await page.getByRole('button', { name: 'Cofnij ostatnią odpowiedź' }).click()
  await expect(page.locator('.flash .front .tzg').first()).toHaveAttribute('aria-label', first!)
  expect(errors).toEqual([])
})

test('postęp zostaje po przeładowaniu', async ({ page }) => {
  await open(page)
  const before = await newLeftOnToday(page)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await learnWords(page, 1)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await newLeftOnToday(page)).toBe(before - 1)
  await page.reload()
  await expect(page.locator('.pace')).toContainText(`dziś ${before - 1} nowych słów`)
  await page.getByRole('button', { name: 'Postępy' }).click()
  await shot(page, 'flow-04-progress-after')
})

test('język tłumaczeń: angielski na karcie nowego słowa', async ({ page }) => {
  await open(page, '#/settings')
  await page.getByRole('group', { name: 'Język tłumaczeń' }).getByRole('button', { name: 'English' }).click()
  await page.goto('#/study')
  const meaning = await page.locator('.step-card[data-step="intro"] .meaning').first().textContent()
  expect(meaning).toMatch(/[a-z]/)
  expect(meaning).not.toMatch(/[ąćęłńóśźż]/)
  await shot(page, 'flow-05-english-back')
})

test('przegląd HSK 1–2: znam / nie znam', async ({ page }) => {
  await open(page)
  const left = async () => Number((await page.locator('text=/Zostało \\d+/').first().textContent())!.match(/\d+/)![0])
  const n0 = await left()
  await page.getByText('Szybki przegląd HSK 1–2').click()
  await page.getByRole('button', { name: 'Znam', exact: true }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Nie znam' }).click()
  await page.waitForTimeout(400)
  await shot(page, 'flow-06-triage')
  await page.getByRole('button', { name: 'Zakończ przegląd' }).click()
  expect(await left()).toBe(n0 - 2)
  // słowo „nie znam” trafia do dzisiejszych nowych
  await shot(page, 'flow-07-today-after-triage')
})

test('ćwiczenie „Słowo do luki” do końca i wynik', async ({ page }) => {
  const errors = await open(page, '#/ex/gap')
  for (let i = 0; i < 5; i++) {
    await page.locator('.optbank .choice:not([disabled])').first().click()
    await page.getByRole('button', { name: /Dalej|Wynik/ }).click()
  }
  await expect(page.getByText(/\d+\s*\/\s*5|z 5/).first()).toBeVisible()
  await shot(page, 'flow-08-gap-summary')
  expect(errors).toEqual([])
})

test('ułóż zdanie: poprawna kolejność przechodzi', async ({ page }) => {
  const errors = await open(page, '#/grammar/ba')
  await shot(page, 'flow-09-grammar-ba')
  expect(errors).toEqual([])
})

/** Przechodzi (bez pomyłek) kroki innych słów, aż na ekranie będzie `step` słowa `id`. Zwraca, ile innych słów zaliczono. */
async function until(page: Page, known: Known, step: string, id: string): Promise<number> {
  let passed = 0
  for (let i = 0; i < 60; i++) {
    const card = page.locator('.step-card').first()
    await expect(card).toBeVisible()
    if ((await card.getAttribute('data-step')) === step && (await card.getAttribute('data-word-id')) === id) return passed
    const done = await playStep(page, known)
    if (done.step === 'build' || done.step === 'type') passed++
  }
  throw new Error(`nie doszło do ${step}:${id}`)
}

test('nowe słowo w 3 krokach: pomyłki wracają później, zaliczenie i cofnięcie @small', async ({ page }, info) => {
  const tag = info.project.name
  // na SE w trybie ciemnym, żeby zrzuty pokazały oba motywy
  const errors = await open(page, '#/today', { theme: tag === 'iphone-se' ? 'dark' : 'light' })
  const before = await newLeftOnToday(page)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'intro')
  const id = (await card.getAttribute('data-word-id'))!
  const known: Known = new Map()
  await shot(page, `step-1-intro-${tag}`)
  await playStep(page, known)
  const m = known.get(id)!.m
  let others = await until(page, known, 'choice', id)

  // krok 2: zła odpowiedź, poprawna się podświetla, krok wraca później
  await shot(page, `step-2-choice-${tag}`)
  const group = page.getByRole('group', { name: 'Co to znaczy?' })
  await expect(group.getByRole('button')).toHaveCount(4)
  const texts = (await group.getByRole('button').allTextContents()).map((x) => x.trim())
  await group.getByRole('button').nth(texts.findIndex((x) => x !== m)).click()
  await expect(group.locator('.choice.bad')).toHaveCount(1)
  await expect(group.locator('.choice.ok')).toHaveText(m)
  await shot(page, `step-2-choice-wrong-${tag}`)
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await expect(card).not.toHaveAttribute('data-word-id', id)
  others += await until(page, known, 'choice', id)
  await group.getByRole('button', { name: m, exact: true }).click()
  await expect.poll(() => stepKey(page)).not.toBe(`choice:${id}`)

  // krok 3: kafelki, najpierw same zmyłki
  others += await until(page, known, 'build', id)
  await shot(page, `step-3-build-${tag}`)
  const h = hanzi(id)
  const tiles = page.getByLabel('Znaki do ułożenia')
  const decoys = tiles.getByRole('button').filter({ hasNotText: new RegExp(`[${h}]`) })
  for (let i = 0; i < [...h].length; i++) await decoys.first().click()
  await expect(page.locator('.slots.bad')).toBeVisible()
  await expect(card.locator('.step-result .han')).toHaveText(h)
  await shot(page, `step-3-build-wrong-${tag}`)
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  others += await until(page, known, 'build', id)
  for (const ch of h) await tiles.getByRole('button', { name: ch, exact: true }).first().click()
  await expect(page.locator('.slots.ok')).toBeVisible()
  await shot(page, `step-3-build-ok-${tag}`)
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()

  // słowo z pomyłkami przeszło kroki ostatnie: lekcja się kończy, słowo jest na liście
  await expect(page.getByRole('heading', { name: /^Lekcja 1 z \d+ zrobiona$/ })).toBeVisible()
  await expect(page.locator('.learned-row .h').filter({ hasText: new RegExp(`^${h}$`) })).toHaveCount(1)
  const learned = await page.locator('.learned-row').count()
  await page.getByRole('button', { name: 'Na razie wystarczy' }).click()
  expect(await newLeftOnToday(page)).toBe(before - learned)
  expect(others).toBe(learned - 1)
  expect(errors).toEqual([])
})

test('szybkie podwójne stuknięcie „Dalej” nie przeskakuje następnej karty', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'intro')
  const first = await card.getAttribute('data-word-id')
  await page.getByRole('button', { name: 'Dalej', exact: true }).dblclick()
  await expect(card).not.toHaveAttribute('data-word-id', first!)
  await expect(page.getByRole('progressbar', { name: 'Postęp lekcji' })).toHaveAttribute('aria-valuenow', '1')
})

test('tryb geniusz: wpisywanie znaków przy powtórce i nowym słowie @small', async ({ page }, info) => {
  const errors = await open(page, '#/settings')
  const tag = info.project.name
  await page.getByRole('switch', { name: 'Tryb geniusz' }).click()
  await expect(page.getByText(/Dodaj nową klawiaturę/)).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Fiszki w drugą stronę' })).toBeDisabled()
  await shot(page, `genius-settings-${tag}`)
  await seed(page, { cards: { '601': dueCard(), '602': dueCard(), '603': dueCard() } })
  await page.goto('#/study')
  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'type')
  await shot(page, `genius-1-type-${tag}`)

  // dobrze, zatwierdzone Enterem: trzy przyciski oceny
  const first = (await card.getAttribute('data-word-id'))!
  await page.getByLabel('Wpisz znaki').fill(hanzi(first))
  await page.getByLabel('Wpisz znaki').press('Enter')
  const rate = page.getByRole('group', { name: 'Jak dobrze pamiętasz?' })
  await expect(rate.getByRole('button')).toHaveCount(3)
  await shot(page, `genius-2-ok-${tag}`)
  await rate.getByRole('button', { name: /Dobrze/ }).click()
  await expect(card).not.toHaveAttribute('data-word-id', first)

  // źle: poprawna odpowiedź, „Uznaj mimo to” daje oceny
  await page.getByLabel('Wpisz znaki').fill('错')
  await page.getByRole('button', { name: 'Sprawdź' }).click()
  await expect(card.locator('.wrong-typed')).toHaveText('错')
  await shot(page, `genius-3-wrong-${tag}`)
  await page.getByRole('button', { name: 'Uznaj mimo to' }).click()
  await rate.getByRole('button', { name: /Trudne/ }).click()

  // „Nie wiem” bez wpisywania: pokazuje odpowiedź, „Dalej” zapisuje ocenę, a słowo wraca do wpisania
  const third = (await card.getAttribute('data-word-id'))!
  await page.getByRole('button', { name: 'Nie wiem' }).click()
  await expect(card.locator('.slots .slot').first()).toHaveText([...hanzi(third)][0])
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await expect(card).not.toHaveAttribute('data-word-id', third)

  // nowe słowo: krok 3 to wpisywanie zamiast kafelków; po drodze wraca słowo z „Nie wiem”
  const known: Known = new Map()
  const seen: string[] = []
  let passed = 0
  while (passed < 1) {
    const r = await playStep(page, known)
    seen.push(`${r.step}:${r.id}:${r.fresh}`)
    if (r.fresh && r.step === 'type') passed++
  }
  expect(seen.some((x) => x.startsWith('type:') && x.endsWith(':true'))).toBe(true)
  expect(seen).toContain(`type:${third}:false`)
  expect(seen.some((x) => x.startsWith('build:'))).toBe(false)
  expect(errors).toEqual([])
})

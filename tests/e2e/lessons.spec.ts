import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dueCard, learnWords, lessonUnits, newLeftOnToday, open, playStep, seed, shot, stepKey, type Known } from './helpers'

const WORDS: { id: number; h: string; pl: string }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const word = (id: string | number) => WORDS.find((w) => w.id === Number(id))!

/** 10 nowych słów dziennie, jak u użytkownika: cel to 2 lekcje po 5 słów. */
const TEN = { settings: { newMode: 'manual', newPerDay: 10, lang: 'pl' } }
/** Same powtórki: bez nowych słów. */
const NO_NEW = { settings: { newMode: 'manual', newPerDay: 0, lang: 'pl' } }

const bar = (page: Page) => page.getByRole('progressbar', { name: 'Postęp lekcji' })

test('cel na dziś, lekcja wznawiana po wyjściu i przeładowaniu, zła odpowiedź wraca do skutku @small', async ({ page }, info) => {
  const tag = info.project.name
  const errors = await open(page, '#/today', { theme: tag === 'iphone-se' ? 'dark' : 'light' })
  await seed(page, TEN)
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 2')
  await expect(page.getByRole('img', { name: 'Lekcje na dziś: 0 z 2 zrobione' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toHaveText('Następna: 5 nowych słów, ok. 2 min.')
  await shot(page, `lesson-0-today-${tag}`)

  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  await expect(bar(page)).toHaveAttribute('aria-valuemax', '15')
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '0')
  const known: Known = new Map()
  for (let i = 0; i < 4; i++) await playStep(page, known)
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '4')
  const here = await stepKey(page)
  await shot(page, `lesson-1-bar-${tag}`)

  // wyjście w trakcie: „Dokończ lekcję”, ta sama karta i ten sam pasek, także po przeładowaniu
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.getByRole('button', { name: 'Dokończ lekcję 1' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toContainText('Lekcja w toku: 27% zrobione')
  await shot(page, `lesson-2-today-resume-${tag}`)
  await page.reload()
  await page.getByRole('button', { name: 'Dokończ lekcję 1' }).click()
  expect(await stepKey(page)).toBe(here)
  expect(await lessonUnits(page)).toBe(4)

  // zła odpowiedź przy wyborze z 4: pasek stoi, słowo wraca, lekcja nie kończy się bez dobrej odpowiedzi
  let target = ''
  let choiceSeen = 0
  for (let i = 0; i < 80 && (await page.locator('.step-card, .flash').count()); i++) {
    const card = page.locator('.step-card').first()
    const key = await stepKey(page)
    const [step, id] = key.split(':')
    if (step === 'choice' && (!target || id === target)) {
      target = id
      choiceSeen++
      if (choiceSeen === 1) {
        const units = await lessonUnits(page)
        const group = page.getByRole('group', { name: 'Co to znaczy?' })
        const texts = (await group.getByRole('button').allTextContents()).map((x) => x.trim())
        await group.getByRole('button').nth(texts.findIndex((x) => x !== word(id).pl)).click()
        await page.getByRole('button', { name: 'Dalej', exact: true }).click()
        await expect(card).not.toHaveAttribute('data-word-id', id)
        expect(await lessonUnits(page)).toBe(units)
        continue
      }
    }
    await playStep(page, known)
  }
  expect(choiceSeen).toBe(2)

  // koniec lekcji: lista słów, cel dnia, następna lekcja
  await expect(page.getByRole('heading', { name: 'Lekcja 1 z 2 zrobiona' })).toBeVisible()
  await expect(page.locator('.learned-row')).toHaveCount(5)
  await expect(page.locator('.learned h3')).toHaveText('5 nowych słów · wrócą jutro')
  await expect(page.getByRole('img', { name: 'Lekcje na dziś: 1 z 2 zrobione' })).toBeVisible()
  await shot(page, `lesson-3-end-${tag}`)
  await page.getByRole('button', { name: 'Następna lekcja' }).click()
  await expect(page.locator('.step-card').first()).toHaveAttribute('data-step', 'intro')
  expect(await lessonUnits(page)).toBe(0)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 2 z 2')
  await expect(page.getByRole('button', { name: 'Dokończ lekcję 2' })).toBeVisible()
  expect(errors).toEqual([])
})

test('fiszka „Nie wiem” wraca jako wybór z 4, aż będzie dobrze; potem cel zrobiony', async ({ page }) => {
  const errors = await open(page)
  await seed(page, { ...NO_NEW, cards: { '601': dueCard() } })
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 1')
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
  await page.getByRole('group', { name: 'Jak dobrze pamiętasz?' }).getByRole('button', { name: /Nie wiem/ }).click()

  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'choice')
  await expect(card).toHaveAttribute('data-word-id', '601')
  await expect(card.locator('.tag', { hasText: 'powtórka' })).toBeVisible()
  expect(await lessonUnits(page)).toBe(0)
  await shot(page, 'lesson-relearn-choice')
  // zła odpowiedź na ostatnim słowie lekcji: wraca od razu
  const group = page.getByRole('group', { name: 'Co to znaczy?' })
  const texts = (await group.getByRole('button').allTextContents()).map((x) => x.trim())
  await group.getByRole('button').nth(texts.findIndex((x) => x !== word(601).pl)).click()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await expect(card).toHaveAttribute('data-step', 'choice')
  await expect(page.getByRole('heading', { name: /zrobion/ })).toHaveCount(0)
  await group.getByRole('button', { name: word(601).pl, exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Cel na dziś zrobiony' })).toBeVisible()
  await expect(page.getByText('1 powtórka, za pierwszym razem dobrze 0%.')).toBeVisible()
  await page.getByRole('button', { name: 'Wróć do „Dziś”' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('1/1 ✓')
  await expect(page.locator('.goal-done')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Dodatkowa lekcja · 5 nowych słów' })).toBeVisible()
  await shot(page, 'lesson-goal-done')
  expect(errors).toEqual([])
})

test('słowa w nauce wracają jako ćwiczenia: po „Nie wiem” wybór z 4, inaczej kafelki', async ({ page }) => {
  const errors = await open(page)
  const now = Date.now()
  const learning = { ...dueCard(now), state: 1, scheduled_days: 0, stability: 0.2, reps: 4 }
  const young = { ...dueCard(now), scheduled_days: 3, stability: 3 }
  await seed(page, { ...NO_NEW, cards: { '601': { ...learning, due: now - 120_000 }, '602': young } })
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'choice')
  await expect(card).toHaveAttribute('data-word-id', '601')
  const known: Known = new Map()
  await playStep(page, known)
  await expect(card).toHaveAttribute('data-step', 'build')
  await expect(card).toHaveAttribute('data-word-id', '602')
  await shot(page, 'lesson-young-build')
  await playStep(page, known)
  await expect(page.getByText('2 powtórki, za pierwszym razem dobrze 100%.')).toBeVisible()
  expect(errors).toEqual([])
})

test('plakietka na ikonie: liczba lekcji zostałych na dziś', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __badge: number | null }
    w.__badge = null
    Object.assign(navigator, {
      setAppBadge: async (n: number) => void (w.__badge = n),
      clearAppBadge: async () => void (w.__badge = 0),
    })
  })
  await open(page)
  await seed(page, TEN)
  const hide = async () => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const n = await page.evaluate(() => (window as unknown as { __badge: number | null }).__badge)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    return n
  }
  expect(await hide()).toBe(2)
  // lekcja w toku liczy się jako jedna, jej słowa nie drugi raz
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  await playStep(page, new Map())
  expect(await hide()).toBe(2)
  await seed(page, { ...NO_NEW, lesson: null, cards: {} })
  expect(await hide()).toBe(0)
})

test('cofnięcie zaliczenia wraca do kafelków i nie liczy słowa; lekcja czeka na dokończenie', async ({ page }) => {
  const errors = await open(page)
  await seed(page, { settings: { newMode: 'manual', newPerDay: 2, lang: 'pl' } })
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  const known: Known = new Map()
  const card = page.locator('.step-card').first()
  // poznanie, poznanie, wybór, wybór: teraz kafelki pierwszego słowa
  for (let i = 0; i < 4; i++) await playStep(page, known)
  await expect(card).toHaveAttribute('data-step', 'build')
  const id = (await card.getAttribute('data-word-id'))!
  await playStep(page, known)
  await expect(card).not.toHaveAttribute('data-word-id', id)
  await page.getByRole('button', { name: 'Cofnij ostatnią odpowiedź' }).click()
  await expect(card).toHaveAttribute('data-step', 'build')
  await expect(card).toHaveAttribute('data-word-id', id)
  expect(await lessonUnits(page)).toBe(4)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await newLeftOnToday(page)).toBe(2)
  await page.getByRole('button', { name: 'Dokończ lekcję 1' }).click()
  await expect(card).toHaveAttribute('data-word-id', id)
  await learnWords(page, 1, known)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await newLeftOnToday(page)).toBe(1)
  expect(errors).toEqual([])
})

test('lekcja otwarta przez noc: rano zaczyna się nowa, a wczorajsza nie wraca', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T22:00:00'))
  const errors = await open(page)
  await seed(page, TEN)
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  const known: Known = new Map()
  for (let i = 0; i < 3; i++) await playStep(page, known)
  expect(await lessonUnits(page)).toBe(3)

  // apka została otwarta na lekcji; rano wraca na ekran
  await page.clock.setFixedTime(new Date('2026-12-13T09:00:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '0')
  await expect(page.locator('.step-card').first()).toHaveAttribute('data-step', 'intro')
  await playStep(page, known)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.getByRole('button', { name: 'Dokończ lekcję 1' })).toBeVisible()
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 2')

  // zapis z wczoraj po przeładowaniu następnego dnia też nie wraca
  await page.getByRole('button', { name: 'Dokończ lekcję 1' }).click()
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ucz się · lekcja 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  expect(await lessonUnits(page)).toBe(0)
  expect(errors).toEqual([])
})

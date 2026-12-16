import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dayKey } from '../../src/lib/core'
import { ALL_L12_UNKNOWN, ALL_L3_LEARNED, dueCard, learnWords, lessonUnits, noHorizontalScroll, open, playStep, seed, shot, stepKey, wordsLeftOnToday, type Known } from './helpers'

const WORDS: { id: number; h: string; pl: string }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const word = (id: string | number) => WORDS.find((w) => w.id === Number(id))!

/** Jak u użytkownika: całe HSK 1–2 jako „nie umiem”. Pierwszy temat (Powitania, 12 słów) to lekcje po 4 słowa. */
const ALL = { settings: { lang: 'pl' }, triage: ALL_L12_UNKNOWN }
const TOPIC1 = 'Powitania i grzeczności'

const bar = (page: Page) => page.getByRole('progressbar', { name: 'Postęp lekcji' })

test('cel na dziś, lekcja wznawiana po wyjściu i przeładowaniu, zła odpowiedź wraca do skutku @small', async ({ page }, info) => {
  const tag = info.project.name
  const errors = await open(page, '#/today', { theme: tag === 'iphone-se' ? 'dark' : 'light' })
  await seed(page, ALL)
  await expect(page.locator('.goal-head .val')).toHaveText('1 lekcja')
  await expect(page.getByRole('img', { name: 'Dzisiejsza lekcja: do zrobienia' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toHaveText(`${TOPIC1} · 4 nowe słowa, ok. 2 min.`)
  await shot(page, `lesson-0-today-${tag}`)

  await page.getByRole('button', { name: 'Ucz się' }).click()
  await expect(page.locator('.lesson-topic')).toHaveText(TOPIC1)
  await expect(bar(page)).toHaveAttribute('aria-valuemax', '12')
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '0')
  const known: Known = new Map()
  for (let i = 0; i < 4; i++) await playStep(page, known)
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '4')
  const here = await stepKey(page)
  await shot(page, `lesson-1-bar-${tag}`)

  // wyjście w trakcie: „Dokończ lekcję”, ta sama karta i ten sam pasek, także po przeładowaniu
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.getByRole('button', { name: 'Dokończ lekcję' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toContainText('Lekcja w toku: 33% zrobione')
  await shot(page, `lesson-2-today-resume-${tag}`)
  await page.reload()
  await page.getByRole('button', { name: 'Dokończ lekcję' }).click()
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

  // koniec lekcji: jedna lekcja zamyka cel dnia; następna tylko na życzenie
  await expect(page.getByRole('heading', { name: 'Cel na dziś zrobiony' })).toBeVisible()
  await expect(page.locator('.learned-row')).toHaveCount(4)
  await expect(page.locator('.learned h3')).toHaveText('4 nowe słowa · wrócą jutro')
  await expect(page.locator('.topic-progress')).toHaveText(`Temat „${TOPIC1}”: poznane 4 z 12 słów`)
  await expect(page.getByRole('img', { name: 'Dzisiejsza lekcja: zrobiona' })).toBeVisible()
  await shot(page, `lesson-3-end-${tag}`)
  await page.getByRole('button', { name: 'Wróć do „Dziś”' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Zrobiony ✓')
  await expect(page.getByRole('button', { name: 'Ucz się' })).toHaveCount(0)
  await page.goto('#/study')
  await expect(page.getByRole('heading', { name: 'Na dziś nic więcej' })).toBeVisible()

  // dodatkowa lekcja: cel zostaje zrobiony, także gdy lekcja jest w toku
  await page.goto('#/today')
  await page.getByRole('button', { name: `Dodatkowa lekcja · ${TOPIC1}` }).click()
  await expect(page.locator('.step-card').first()).toHaveAttribute('data-step', 'intro')
  expect(await lessonUnits(page)).toBe(0)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Zrobiony ✓')
  await expect(page.getByRole('button', { name: 'Dokończ dodatkową lekcję' })).toBeVisible()
  expect(errors).toEqual([])
})

test('fiszka „Nie wiem” wraca jako wybór z 4, aż będzie dobrze; potem cel zrobiony', async ({ page }) => {
  const errors = await open(page)
  // 504: zdanie z nieznanymi słowami HSK 3, więc powtórka jest fiszką
  await seed(page, {
    settings: { lang: 'pl' },
    cards: { '504': dueCard() },
    lesson: {
      day: dayKey(Date.now()),
      queue: [{ key: '504', wordId: 504, dir: 'r', isNew: false, step: 'review', miss: 0 }],
      goal: 1,
      units: 0,
      stats: { reviews: 0, fresh: 0, ok: 0 },
      learned: [],
    },
  })
  await page.getByRole('button', { name: 'Dokończ lekcję' }).click()
  await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
  await page.getByRole('group', { name: 'Jak dobrze pamiętasz?' }).getByRole('button', { name: /Nie wiem/ }).click()

  const card = page.locator('.step-card').first()
  await expect(card).toHaveAttribute('data-step', 'choice')
  await expect(card).toHaveAttribute('data-word-id', '504')
  await expect(card.locator('.tag', { hasText: 'powtórka' })).toBeVisible()
  expect(await lessonUnits(page)).toBe(0)
  await shot(page, 'lesson-relearn-choice')
  // zła odpowiedź na ostatnim słowie lekcji: wraca od razu
  const group = page.getByRole('group', { name: 'Co to znaczy?' })
  const texts = (await group.getByRole('button').allTextContents()).map((x) => x.trim())
  await group.getByRole('button').nth(texts.findIndex((x) => x !== word(504).pl)).click()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await expect(card).toHaveAttribute('data-step', 'choice')
  await expect(page.getByRole('heading', { name: /zrobion/ })).toHaveCount(0)
  await group.getByRole('button', { name: word(504).pl, exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Cel na dziś zrobiony' })).toBeVisible()
  await expect(page.getByText('1 powtórka, za pierwszym razem dobrze 0%.')).toBeVisible()
  await page.getByRole('button', { name: 'Wróć do „Dziś”' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Zrobiony ✓')
  await expect(page.locator('.goal-done')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Dodatkowa lekcja · \S/ })).toBeVisible()
  await shot(page, 'lesson-goal-done')
  expect(errors).toEqual([])
})

test('słowa w nauce wracają jako ćwiczenia: po „Nie wiem” wybór z 4, inaczej kafelki', async ({ page }) => {
  const errors = await open(page)
  const now = Date.now()
  const learning = { ...dueCard(now), state: 1, scheduled_days: 0, stability: 0.2, reps: 4 }
  const young = { ...dueCard(now), scheduled_days: 3, stability: 3 }
  await seed(page, { settings: { lang: 'pl' }, cards: { ...ALL_L3_LEARNED(), '601': { ...learning, due: now - 120_000 }, '602': young } })
  await expect(page.locator('.goal-sub')).toHaveText('Dzień powtórek · 2 powtórki, ok. 1 min.')
  await page.getByRole('button', { name: 'Ucz się' }).click()
  const card = page.locator('.step-card').first()
  // świeże słowo: wybór z 4 albo wybierz pinyin
  await expect(card).toHaveAttribute('data-step', /^(choice|pinyin)$/)
  await expect(card).toHaveAttribute('data-word-id', '601')
  const known: Known = new Map()
  await playStep(page, known)
  // młode słowo: kafelki albo uzupełnij zdanie
  await expect(card).toHaveAttribute('data-step', /^(build|gap)$/)
  await expect(card).toHaveAttribute('data-word-id', '602')
  await shot(page, 'lesson-young-build')
  await playStep(page, known)
  await expect(page.getByText('2 powtórki, za pierwszym razem dobrze 100%.')).toBeVisible()
  expect(errors).toEqual([])
})

test('plakietka na ikonie: 1, dopóki dzisiejsza lekcja czeka', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __badge: number | null }
    w.__badge = null
    Object.assign(navigator, {
      setAppBadge: async (n: number) => void (w.__badge = n),
      clearAppBadge: async () => void (w.__badge = 0),
    })
  })
  await open(page)
  await seed(page, ALL)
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
  expect(await hide()).toBe(1)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await playStep(page, new Map())
  expect(await hide()).toBe(1)
  await seed(page, { lesson: null, lessonsDone: { day: dayKey(Date.now()), n: 1 } })
  expect(await hide()).toBe(0)
  // nic do nauki: też bez plakietki
  await seed(page, { lessonsDone: { day: '', n: 0 }, triage: {}, cards: ALL_L3_LEARNED() })
  expect(await hide()).toBe(0)
})

test('cofnięcie zaliczenia wraca do kafelków i nie liczy słowa; lekcja czeka na dokończenie', async ({ page }) => {
  const errors = await open(page)
  await seed(page, ALL)
  const before = await wordsLeftOnToday(page)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  const known: Known = new Map()
  const card = page.locator('.step-card').first()
  // do pierwszych kafelków
  for (let i = 0; i < 30 && (await card.getAttribute('data-step')) !== 'build'; i++) await playStep(page, known)
  await expect(card).toHaveAttribute('data-step', 'build')
  const id = (await card.getAttribute('data-word-id'))!
  const units = await lessonUnits(page)
  await playStep(page, known)
  await expect(card).not.toHaveAttribute('data-word-id', id)
  await page.getByRole('button', { name: 'Cofnij ostatnią odpowiedź' }).click()
  await expect(card).toHaveAttribute('data-step', 'build')
  await expect(card).toHaveAttribute('data-word-id', id)
  expect(await lessonUnits(page)).toBe(units)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await wordsLeftOnToday(page)).toBe(before)
  await page.getByRole('button', { name: 'Dokończ lekcję' }).click()
  await expect(card).toHaveAttribute('data-word-id', id)
  await learnWords(page, 1, known)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await wordsLeftOnToday(page)).toBe(before - 1)
  expect(errors).toEqual([])
})

test('lekcja otwarta przez noc: rano zaczyna się nowa, a wczorajsza nie wraca', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T22:00:00'))
  const errors = await open(page)
  await seed(page, ALL)
  await page.getByRole('button', { name: 'Ucz się' }).click()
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
  await expect(page.getByRole('button', { name: 'Dokończ lekcję' })).toBeVisible()
  await expect(page.locator('.goal-head .val')).toHaveText('1 lekcja')

  // zapis z wczoraj po przeładowaniu następnego dnia też nie wraca
  await page.getByRole('button', { name: 'Dokończ lekcję' }).click()
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ucz się' })).toBeVisible()
  await page.getByRole('button', { name: 'Ucz się' }).click()
  expect(await lessonUnits(page)).toBe(0)
  expect(errors).toEqual([])
})

test('lekcja kończąca temat: „Dziś” i ekran końca mówią to samo, potem następny temat', async ({ page }) => {
  const errors = await open(page)
  const topics: { id: string; pl: string; words: number[] }[] = JSON.parse(readFileSync('src/data/topics.json', 'utf8'))
  const greet = topics.find((t) => t.id === 'powitania')!
  // 8 z 12 słów tematu już poznane (powtórki dopiero za kilka dni): zostają 4 na jedną lekcję
  const later = { ...dueCard(), due: Date.now() + 5 * 86_400_000 }
  await seed(page, { ...ALL, cards: Object.fromEntries(greet.words.slice(0, 8).map((id) => [String(id), later])) })
  await expect(page.locator('.goal-sub')).toContainText(`${TOPIC1} · 4 nowe słowa`)
  await page.goto('#/settings')
  await expect(page.getByText('Jedna lekcja dziennie')).toBeVisible()
  await noHorizontalScroll(page)
  await shot(page, 'settings-one-lesson')
  await page.goto('#/today')
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await expect(page.locator('.lesson-topic')).toHaveText(TOPIC1)
  await playAll(page)
  await expect(page.getByRole('heading', { name: 'Cel na dziś zrobiony' })).toBeVisible()
  await expect(page.locator('.learned-row')).toHaveCount(4)
  await expect(page.locator('.topic-progress')).toHaveText(`Temat „${TOPIC1}”: wszystkie słowa poznane`)
  await shot(page, 'lesson-topic-done')
  await page.getByRole('button', { name: 'Wróć do „Dziś”' }).click()
  await expect(page.getByRole('button', { name: 'Dodatkowa lekcja · Ja, ty, my (1)' })).toBeVisible()
  expect(errors).toEqual([])
})

/** Cała lekcja bez pomyłek. */
async function playAll(page: Page) {
  const known: Known = new Map()
  for (let i = 0; i < 80 && (await page.locator('.step-card, .flash').count()); i++) await playStep(page, known)
}

const time = (s: string) => new Date(`${s}+01:00`).getTime()
/** Nauka 11–14.12, 15.12 bez lekcji (stan użytkownika z 16.12): 36 słów, z tego 25 powtórek na dziś. */
function missedYesterday() {
  const ids = WORDS.filter((w) => w.id > 500 && w.id <= 536).map((w) => w.id)
  const t = time('2026-12-16T08:00:00')
  const day = (d: number) => ({ t: time(`2026-12-${d}T18:00:00`), k: '501', r: 3, s: 2, i: 1 })
  return {
    ...ALL,
    logs: [11, 12, 13, 14].map(day),
    cards: Object.fromEntries(ids.map((id, i) => [String(id), { ...dueCard(t), scheduled_days: 1, stability: 1.5, due: i < 25 ? t - 60_000 * (i + 1) : t + 3 * 86_400_000 }])),
  }
}

test('ratowanie serii: wczorajsza lekcja zalicza wczoraj, dzisiejsza dalej czeka @small', async ({ page }, info) => {
  test.setTimeout(150_000) // dwie pełne lekcje
  const tag = info.project.name
  await page.clock.setFixedTime(time('2026-12-16T18:00:00'))
  const errors = await open(page)
  await seed(page, missedYesterday())
  const seria = page.getByRole('region', { name: 'Seria' })
  await expect(seria).toContainText(/0\s*dni nauki z rzędu/)
  await expect(seria).toContainText('Zrób ją dzisiaj, a uratujesz serię 4 dni.')
  await expect(page.locator('.goal-head .val')).toHaveText('1 lekcja')
  await expect(page.locator('.goal-sub')).toHaveText(`${TOPIC1} · 4 nowe słowa i 15 powtórek, ok. 5 min.`)
  await noHorizontalScroll(page)
  await shot(page, `rescue-0-today-${tag}`)

  await page.getByRole('button', { name: 'Zrób wczorajszą lekcję' }).click()
  await expect(page.locator('.lesson-topic')).toHaveText(`Wczorajsza lekcja · ${TOPIC1}`)
  const known: Known = new Map()
  await playStep(page, known)
  await page.clock.setFixedTime(time('2026-12-16T18:02:00'))
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  // przerwana: seria jeszcze nie uratowana, wraca do tej samej lekcji także po przeładowaniu
  await page.reload()
  await expect(seria).toContainText(/Wczorajsza lekcja w toku: \d+% zrobione/)
  await expect(seria).toContainText(/0\s*dni nauki z rzędu/)
  await expect(seria.locator('.dot.today')).not.toHaveClass(/\bon\b/)
  await expect(page.locator('.goal-sub')).toHaveText('Dzisiejsza lekcja czeka, aż dokończysz wczorajszą.')
  await expect(page.getByRole('img', { name: 'Dzisiejsza lekcja: do zrobienia' })).toBeVisible()
  await shot(page, `rescue-1-resume-${tag}`)
  await page.getByRole('button', { name: 'Dokończ wczorajszą lekcję' }).click()
  await playAll(page)
  await expect(page.getByRole('heading', { name: 'Seria uratowana' })).toBeVisible()
  await expect(page.getByText('5 dni nauki z rzędu. Została jeszcze dzisiejsza lekcja.')).toBeVisible()
  await shot(page, `rescue-2-end-${tag}`)

  // jedna lekcja nie zalicza dwóch dni: dzisiaj dalej czeka
  await page.getByRole('button', { name: 'Na razie wystarczy' }).click()
  await expect(seria).toContainText(/5\s*dni nauki z rzędu/)
  await expect(seria.locator('.dot.on')).toHaveCount(5)
  await expect(seria.locator('.dot.today')).not.toHaveClass(/\bon\b/)
  await expect(page.getByRole('button', { name: 'Zrób wczorajszą lekcję' })).toHaveCount(0)
  await expect(page.locator('.goal-sub')).toContainText('4 nowe słowa i 10 powtórek')
  await shot(page, `rescue-3-today-left-${tag}`)

  // po przeładowaniu zostaje; dzisiejsza lekcja dokłada szósty dzień
  await page.clock.setFixedTime(time('2026-12-16T18:20:00'))
  await page.reload()
  await expect(seria).toContainText(/5\s*dni nauki z rzędu/)
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await expect(page.locator('.lesson-topic')).toHaveText(TOPIC1)
  await playAll(page)
  await expect(page.getByRole('heading', { name: 'Cel na dziś zrobiony' })).toBeVisible()
  await expect(page.getByText('6 dni nauki z rzędu. Kolejne słowa jutro.')).toBeVisible()
  // „Postępy”: ratowanie nie wchodzi do wyników ćwiczeń
  await page.goto('#/progress')
  await expect(page.getByText('rescue')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('ratowanie serii po dzisiejszej lekcji i za późno po dwóch dniach', async ({ page }) => {
  test.setTimeout(150_000) // dwie pełne lekcje
  await page.clock.setFixedTime(time('2026-12-16T18:00:00'))
  const errors = await open(page)
  await seed(page, missedYesterday())
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await playStep(page, new Map())
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  // dzisiejsza w toku: najpierw ją dokończ
  await expect(page.getByRole('region', { name: 'Seria' })).toContainText('Dokończ rozpoczętą, potem zrób wczorajszą')
  await expect(page.getByRole('button', { name: 'Zrób wczorajszą lekcję' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Dokończ lekcję' }).click()
  await playAll(page)
  await expect(page.getByText('1 dzień nauki z rzędu. Zrób jeszcze wczorajszą lekcję, a uratujesz serię 4 dni.')).toBeVisible()
  await page.clock.setFixedTime(time('2026-12-16T18:10:00'))
  await page.getByRole('button', { name: 'Zrób wczorajszą lekcję' }).click()
  await playAll(page)
  await expect(page.getByRole('heading', { name: 'Seria uratowana' })).toBeVisible()
  await expect(page.getByText('6 dni nauki z rzędu. Kolejne słowa jutro.')).toBeVisible()

  // dwa dni przerwy: nie ma czego ratować, adres lekcji za wczoraj daje zwykłą dzisiejszą
  await page.clock.setFixedTime(time('2026-12-17T18:00:00'))
  await page.goto('#/today')
  await seed(page, { ...missedYesterday(), exlog: [], lesson: null })
  await expect(page.getByRole('region', { name: 'Seria' })).toContainText(/0\s*dni nauki z rzędu/)
  await expect(page.getByRole('button', { name: 'Zrób wczorajszą lekcję' })).toHaveCount(0)
  await page.goto('#/study/rescue')
  await expect(page.locator('.lesson-topic')).toHaveText(TOPIC1)
  expect(errors).toEqual([])
})

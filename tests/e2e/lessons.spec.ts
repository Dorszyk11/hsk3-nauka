import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ALL_L12_UNKNOWN, dueCard, learnWords, lessonUnits, newLeftOnToday, open, playStep, seed, shot, stepKey, type Known } from './helpers'

const WORDS: { id: number; h: string; pl: string }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const word = (id: string | number) => WORDS.find((w) => w.id === Number(id))!

/**
 * Jak u użytkownika: 10 nowych słów dziennie, całe HSK 1–2 jako „nie umiem”. Pierwszy temat (Powitania, 12 słów)
 * to 3 lekcje po 4 słowa; dzienny limit może przekroczyć o 2 słowa, więc cel to 3 lekcje.
 */
const TEN = { settings: { newMode: 'manual', newPerDay: 10, lang: 'pl' }, triage: ALL_L12_UNKNOWN }
const TOPIC1 = 'Powitania i grzeczności'
/** Same powtórki: bez nowych słów. */
const NO_NEW = { settings: { newMode: 'manual', newPerDay: 0, lang: 'pl' } }

const bar = (page: Page) => page.getByRole('progressbar', { name: 'Postęp lekcji' })

test('cel na dziś, lekcja wznawiana po wyjściu i przeładowaniu, zła odpowiedź wraca do skutku @small', async ({ page }, info) => {
  const tag = info.project.name
  const errors = await open(page, '#/today', { theme: tag === 'iphone-se' ? 'dark' : 'light' })
  await seed(page, TEN)
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 3')
  await expect(page.getByRole('img', { name: 'Lekcje na dziś: 0 z 3 zrobione' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toHaveText(`Następna: ${TOPIC1} · 4 nowe słowa, ok. 2 min.`)
  await shot(page, `lesson-0-today-${tag}`)

  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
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
  await expect(page.getByRole('button', { name: 'Dokończ lekcję 1' })).toBeVisible()
  await expect(page.locator('.goal-sub')).toContainText('Lekcja w toku: 33% zrobione')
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
  await expect(page.getByRole('heading', { name: 'Lekcja 1 z 3 zrobiona' })).toBeVisible()
  await expect(page.locator('.learned-row')).toHaveCount(4)
  await expect(page.locator('.learned h3')).toHaveText('4 nowe słowa · wrócą jutro')
  await expect(page.locator('.topic-progress')).toHaveText(`Temat „${TOPIC1}”: poznane 4 z 12 słów`)
  await expect(page.getByRole('img', { name: 'Lekcje na dziś: 1 z 3 zrobione' })).toBeVisible()
  await shot(page, `lesson-3-end-${tag}`)
  await page.getByRole('button', { name: 'Następna lekcja' }).click()
  await expect(page.locator('.step-card').first()).toHaveAttribute('data-step', 'intro')
  expect(await lessonUnits(page)).toBe(0)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 2 z 3')
  await expect(page.getByRole('button', { name: 'Dokończ lekcję 2' })).toBeVisible()
  expect(errors).toEqual([])
})

test('fiszka „Nie wiem” wraca jako wybór z 4, aż będzie dobrze; potem cel zrobiony', async ({ page }) => {
  const errors = await open(page)
  // 504: zdanie z nieznanymi słowami HSK 3, więc powtórka jest fiszką
  await seed(page, { ...NO_NEW, cards: { '504': dueCard() } })
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 1')
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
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
  await expect(page.locator('.goal-head .val')).toHaveText('1/1 ✓')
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
  await seed(page, { ...NO_NEW, cards: { '601': { ...learning, due: now - 120_000 }, '602': young } })
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  const card = page.locator('.step-card').first()
  // świeże słowo: wybór z 4 albo wybierz pinyin
  await expect(card).toHaveAttribute('data-step', /^(choice|pinyin)$/)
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
  expect(await hide()).toBe(3)
  // lekcja w toku liczy się jako jedna, jej słowa nie drugi raz
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  await playStep(page, new Map())
  expect(await hide()).toBe(3)
  await seed(page, { ...NO_NEW, lesson: null, cards: {} })
  expect(await hide()).toBe(0)
})

test('cofnięcie zaliczenia wraca do kafelków i nie liczy słowa; lekcja czeka na dokończenie', async ({ page }) => {
  const errors = await open(page)
  await seed(page, TEN)
  const before = await newLeftOnToday(page)
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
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
  expect(await newLeftOnToday(page)).toBe(before)
  await page.getByRole('button', { name: 'Dokończ lekcję 1' }).click()
  await expect(card).toHaveAttribute('data-word-id', id)
  await learnWords(page, 1, known)
  await page.getByRole('button', { name: 'Zakończ lekcję' }).click()
  expect(await newLeftOnToday(page)).toBe(before - 1)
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
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 3')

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

test('lekcja kończąca temat: „Dziś”, plan dla przypomnienia i ekran końca mówią to samo', async ({ page }) => {
  const errors = await open(page)
  const topics: { id: string; pl: string; words: number[] }[] = JSON.parse(readFileSync('src/data/topics.json', 'utf8'))
  const greet = topics.find((t) => t.id === 'powitania')!
  // 8 z 12 słów tematu już poznane (powtórki dopiero za kilka dni): zostają 4 na jedną lekcję
  const later = { ...dueCard(), due: Date.now() + 5 * 86_400_000 }
  await seed(page, { ...TEN, cards: Object.fromEntries(greet.words.slice(0, 8).map((id) => [String(id), later])) })
  const planLessons = () =>
    page.evaluate(
      () =>
        new Promise<number | undefined>((resolve) => {
          const req = indexedDB.open('hsk3-nauka')
          req.onsuccess = () => {
            const g = req.result.transaction('kv').objectStore('kv').get('plan')
            g.onsuccess = () => resolve(g.result?.newLessons)
          }
        }),
    )
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 1 z 3')
  await expect(page.locator('.goal-sub')).toContainText(`Następna: ${TOPIC1} · 4 nowe słowa`)
  // linia tempa: słowa z zaplanowanych lekcji (4 + 4 + 4), nie sam limit 10
  await expect(page.locator('.pace')).toContainText('dziś 12 nowych słów')
  await expect.poll(planLessons).toBe(3)
  await page.goto('#/settings')
  await expect(page.getByText('3 lekcje dziennie (po 3–5 słów)')).toBeVisible()
  await page.goto('#/today')
  await page.getByRole('button', { name: 'Ucz się · lekcja 1' }).click()
  await expect(page.locator('.lesson-topic')).toHaveText(TOPIC1)
  const known: Known = new Map()
  for (let i = 0; i < 60 && (await page.locator('.step-card, .flash').count()); i++) await playStep(page, known)
  await expect(page.getByRole('heading', { name: 'Lekcja 1 z 3 zrobiona' })).toBeVisible()
  await expect(page.locator('.learned-row')).toHaveCount(4)
  await expect(page.locator('.topic-progress')).toHaveText(`Temat „${TOPIC1}”: wszystkie słowa poznane`)
  await shot(page, 'lesson-topic-done')
  await expect.poll(planLessons).toBe(2)
  await page.getByRole('button', { name: 'Na razie wystarczy' }).click()
  await expect(page.locator('.goal-head .val')).toHaveText('Lekcja 2 z 3')
  await expect(page.locator('.goal-sub')).toContainText('Następna: Ja, ty, my (1) · 4 nowe słowa')
  expect(errors).toEqual([])
})

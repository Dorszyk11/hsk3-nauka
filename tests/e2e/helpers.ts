import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const DATA: { id: number; h: string; p: string; pl: string; l: number; ex?: { t: string[]; pl: string } }[] = JSON.parse(readFileSync('src/data/words.json', 'utf8'))

/** Wszystkie słowa HSK 1–2 jako „nie umiem” (stan użytkownika od 14.12): lekcje idą pełnymi tematami. */
export const ALL_L12_UNKNOWN: Record<number, 'u'> = Object.fromEntries(DATA.filter((w) => w.l <= 2).map((w) => [w.id, 'u']))

/** Całe HSK 3 już poznane, powtórki dopiero za kilka dni: z pustym przeglądem HSK 1–2 nie ma nowych słów. */
export const ALL_L3_LEARNED = (): Record<string, ReturnType<typeof dueCard>> =>
  Object.fromEntries(DATA.filter((w) => w.l === 3).map((w) => [String(w.id), { ...dueCard(), due: Date.now() + 5 * 86_400_000 }]))

/** Otwiera apkę z czystym stanem, zbiera błędy z konsoli. */
export async function open(page: Page, path = '#/today', opts: { theme?: 'light' | 'dark' } = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  if (opts.theme) await page.emulateMedia({ colorScheme: opts.theme })
  await page.addInitScript(() => localStorage.setItem('hideInstall', '1'))
  await page.goto(path)
  await expect(page.locator('main').first()).toBeVisible()
  return errors
}

/** Strona nie może przewijać się w bok (typowy błąd układu na telefonie). */
export async function noHorizontalScroll(page: Page) {
  await page.waitForTimeout(50)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(over, 'przewijanie w poziomie').toBeLessThanOrEqual(0)
}

export async function shot(page: Page, name: string) {
  await page.waitForTimeout(350)
  await page.screenshot({ path: `tests/e2e/shots/${name}.png`, fullPage: false })
}

/** Elementy, które wystają poza ekran albo na siebie nachodzą tekstem. */
export async function clippedText(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, h1, h2, .t1, .t2, .l, .title'))) {
      const r = el.getBoundingClientRect()
      if (!r.width) continue
      // elementy w pasku przewijanym w bok (np. filtry) mogą wychodzić poza ekran
      let p = el.parentElement
      let inScroller = false
      while (p) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) inScroller = true
        p = p.parentElement
      }
      if (inScroller) continue
      if (r.right > window.innerWidth + 1 || r.left < -1) out.push(`${el.tagName}.${el.className}: ${el.textContent?.slice(0, 30)}`)
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && getComputedStyle(el).textOverflow !== 'ellipsis')
        out.push(`ucięte: ${el.textContent?.slice(0, 30)}`)
    }
    return out
  })
}

/** Karta FSRS w powtórkach, z terminem na teraz (do testów zwykłej fiszki i trybu geniusz). */
export function dueCard(now = Date.now()) {
  return { due: now - 60_000, stability: 10, difficulty: 5, scheduled_days: 10, learning_steps: 0, reps: 3, lapses: 0, state: 2, last_review: now - 10 * 86_400_000 }
}

/** Zapisuje dane wprost w IndexedDB apki (baza hsk3-nauka, magazyn kv) i przeładowuje stronę. */
export async function seed(page: Page, data: Record<string, unknown>) {
  await page.evaluate(async (data) => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('hsk3-nauka')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('kv', 'readwrite')
        for (const [k, v] of Object.entries(data)) tx.objectStore('kv').put(v, k)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, data)
  await page.reload()
  await expect(page.locator('main').first()).toBeVisible()
}

export async function stepKey(page: Page) {
  const card = page.locator('.step-card')
  if (await card.count()) return `${await card.first().getAttribute('data-step')}:${await card.first().getAttribute('data-word-id')}`
  const flash = page.locator('.flash .front .tzg')
  if (await flash.count()) return `card:${await flash.first().getAttribute('aria-label')}:${await page.getByRole('progressbar').getAttribute('aria-valuenow')}`
  return 'brak'
}

/** Postęp lekcji z paska (jednostki: krok nowego słowa albo powtórka). */
export async function lessonUnits(page: Page): Promise<number> {
  return Number(await page.getByRole('progressbar', { name: 'Postęp lekcji' }).getAttribute('aria-valuenow'))
}

/** Ile słów zostało do poznania (z linii pod celem na ekranie „Dziś”). */
export async function wordsLeftOnToday(page: Page): Promise<number> {
  const m = (await page.locator('.pace').textContent())!.match(/zostało (\d+) sł/)
  return m ? Number(m[1]) : 0
}

export type Known = Map<string, { h: string; m: string }>

/**
 * Jedna karta lekcji, bez pomyłki: krok nowego słowa, powtórka jako ćwiczenie albo zwykła fiszka („Dobrze”).
 * Zwraca krok, id słowa i czy to nowe słowo; krok „build” albo „type” nowego słowa to jego zaliczenie.
 */
export async function playStep(page: Page, known: Known): Promise<{ step: string; id: string; fresh: boolean }> {
  const card = page.locator('.step-card, .flash').first()
  await expect(card).toBeVisible()
  if ((await card.getAttribute('class'))!.includes('flash')) {
    const key = await stepKey(page)
    await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
    await page.getByRole('group', { name: 'Jak dobrze pamiętasz?' }).getByRole('button', { name: /Dobrze/ }).click()
    await expect.poll(() => stepKey(page)).not.toBe(key)
    return { step: 'card', id: '', fresh: false }
  }
  const step = (await card.getAttribute('data-step'))!
  const id = (await card.getAttribute('data-word-id'))!
  const fresh = (await card.locator('.tag.jade').count()) > 0
  if (!known.has(id)) {
    const w = DATA.find((x) => x.id === Number(id))!
    known.set(id, { h: w.h, m: w.pl })
  }
  if (step === 'intro') {
    const h = (await card.locator('.tzg').getAttribute('aria-label'))!
    const m = (await card.locator('.meaning').textContent())!.trim()
    known.set(id, { h, m })
    await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  } else if (step === 'choice') {
    await page.getByRole('group', { name: 'Co to znaczy?' }).getByRole('button', { name: known.get(id)!.m, exact: true }).click()
  } else if (step === 'build') {
    const tiles = page.getByLabel('Znaki do ułożenia')
    for (const ch of known.get(id)!.h) await tiles.getByRole('button', { name: ch, exact: true }).first().click()
    await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  } else if (step === 'pinyin') {
    const w = DATA.find((x) => x.id === Number(id))!
    await page.getByRole('group', { name: 'Jak to się czyta?' }).getByRole('button', { name: w.p, exact: true }).click()
  } else if (step === 'gap') {
    await page.getByRole('group', { name: 'Które słowo pasuje?' }).getByRole('button', { name: known.get(id)!.h, exact: true }).click()
  } else if (step === 'meaning') {
    const w = DATA.find((x) => x.id === Number(id))!
    await page.getByRole('group', { name: 'Co znaczy to zdanie?' }).getByRole('button', { name: w.ex!.pl, exact: true }).click()
  } else if (step === 'order') {
    const w = DATA.find((x) => x.id === Number(id))!
    const toks = w.ex!.t.slice()
    if (/^[，。？！、：；…,.?!]+$/.test(toks[toks.length - 1])) toks.pop()
    const tiles = page.getByLabel('Wyrazy do ułożenia')
    for (const t of toks) await tiles.getByRole('button', { name: t, exact: true, disabled: false }).first().click()
    await page.getByRole('button', { name: 'Sprawdź' }).click()
    await expect(page.locator('.answer-line.ok')).toBeVisible()
    await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  } else if (step === 'pairs') {
    const ids = await card.locator('.pairs .col').first().locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-id')!))
    for (const pid of ids) {
      await card.locator(`.pairs .col >> nth=0`).locator(`button[data-id="${pid}"]`).click()
      await card.locator(`.pairs .col >> nth=1`).locator(`button[data-id="${pid}"]`).click()
      await expect(card.locator(`.pairs .col >> nth=0`).locator(`button[data-id="${pid}"]`)).toBeDisabled()
    }
  } else if (step === 'type') {
    await page.getByLabel('Wpisz znaki').fill(known.get(id)!.h)
    await page.getByRole('button', { name: 'Sprawdź' }).click()
    // powtórka w trybie geniusz: oceny; nowe słowo albo powrót po złej odpowiedzi: „Dalej”
    const rate = page.getByRole('group', { name: 'Jak dobrze pamiętasz?' })
    const next = page.getByRole('button', { name: 'Dalej', exact: true })
    await expect(rate.or(next)).toBeVisible()
    if (await rate.isVisible()) await rate.getByRole('button', { name: /Dobrze/ }).click()
    else await next.click()
  } else throw new Error(`nieoczekiwany krok: ${step}`)
  await expect.poll(() => stepKey(page)).not.toBe(`${step}:${id}`)
  return { step, id, fresh }
}

/** Przechodzi kroki nowych słów bez pomyłek, aż `n` słów zostanie zaliczonych. Zwraca listę kroków. */
export async function learnWords(page: Page, n: number, known: Known = new Map()): Promise<string[]> {
  const steps: string[] = []
  let passed = 0
  while (passed < n) {
    expect(steps.length, 'za dużo kroków').toBeLessThan(200)
    const { step, fresh } = await playStep(page, known)
    steps.push(step)
    if (fresh && (step === 'build' || step === 'type')) passed++
  }
  return steps
}

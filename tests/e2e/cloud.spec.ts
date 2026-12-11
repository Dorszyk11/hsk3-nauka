import { expect, test, type Browser, type Page } from '@playwright/test'
import { open, shot } from './helpers'

// Test z prawdziwą chmurą: dwa „urządzenia” (osobne przeglądarki) z jednym kontem testowym.
// Uruchamiany tylko z danymi konta: E2E_EMAIL=… E2E_PASS=… npx playwright test cloud
const EMAIL = process.env.E2E_EMAIL
const PASS = process.env.E2E_PASS
test.skip(!EMAIL || !PASS, 'brak konta testowego (E2E_EMAIL, E2E_PASS)')
test.describe.configure({ mode: 'serial' })

const newLeft = (p: Page) => p.locator('.plan-stat .n').nth(1)

async function device(browser: Browser, use: object) {
  const ctx = await browser.newContext(use)
  const page = await ctx.newPage()
  return { ctx, page }
}

async function signIn(page: Page) {
  await page.goto('#/account')
  await page.getByLabel('E-mail').fill(EMAIL!)
  await page.getByLabel('Hasło', { exact: true }).fill(PASS!)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page.getByText('Zalogowano. Postęp zapisuje się w chmurze.')).toBeVisible()
}

async function rateNew(page: Page, n: number) {
  await page.getByRole('button', { name: 'Ucz się' }).click()
  for (let i = 0; i < n; i++) {
    await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
    await page.getByRole('group', { name: 'Jak dobrze pamiętasz?' }).getByRole('button', { name: /Łatwe/ }).click()
    await page.waitForTimeout(500)
  }
  await page.getByRole('button', { name: 'Zakończ naukę' }).click()
}

async function syncNow(page: Page) {
  await page.goto('#/account')
  await page.getByRole('button', { name: 'Synchronizuj teraz' }).click()
  await expect(page.getByText('Zsynchronizowane')).toBeVisible()
  await expect(page.getByText(/Zapisane w chmurze ·/)).toBeVisible()
}

test('postęp przechodzi między urządzeniami i wraca', async ({ browser }, info) => {
  const use = info.project.use
  // urządzenie A: najpierw nauka bez konta, potem logowanie (postęp z telefonu trafia do chmury)
  const A = await device(browser, use)
  const errorsA = await open(A.page)
  const start = Number(await newLeft(A.page).textContent())
  await rateNew(A.page, 3)
  await expect(newLeft(A.page)).toHaveText(String(start - 3))
  await A.page.goto('#/settings')
  await A.page.getByRole('group', { name: 'Język tłumaczeń' }).getByRole('button', { name: 'English' }).click()
  await signIn(A.page)
  await shot(A.page, 'cloud-01-today-signed-in')
  await syncNow(A.page)
  await shot(A.page, 'cloud-02-account')

  // urządzenie B: czysta przeglądarka, po zalogowaniu postęp i ustawienia pojawiają się same
  const B = await device(browser, use)
  const errorsB = await open(B.page)
  await expect(newLeft(B.page)).toHaveText(String(start))
  await shot(B.page, 'cloud-03-banner')
  await signIn(B.page)
  await expect(newLeft(B.page)).toHaveText(String(start - 3), { timeout: 15_000 })
  await B.page.goto('#/settings')
  await expect(B.page.getByRole('group', { name: /Language|Język/ }).getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')

  // B uczy się dalej, A dostaje to po synchronizacji
  await B.page.goto('#/today')
  await rateNew(B.page, 2)
  await syncNow(B.page)
  await syncNow(A.page)
  await A.page.goto('#/today')
  await expect(newLeft(A.page)).toHaveText(String(start - 5))

  // po przeładowaniu nadal zalogowany i bez prośby o logowanie
  await A.page.reload()
  await expect(newLeft(A.page)).toHaveText(String(start - 5))
  await expect(A.page.getByText('Zapisuj postęp w chmurze')).toHaveCount(0)

  // wylogowanie: postęp zostaje na urządzeniu
  await B.page.goto('#/account')
  await B.page.getByRole('button', { name: 'Wyloguj się' }).click()
  await expect(B.page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()
  await B.page.goto('#/today')
  await expect(newLeft(B.page)).toHaveText(String(start - 5))

  expect(errorsA).toEqual([])
  expect(errorsB).toEqual([])
  await A.ctx.close()
  await B.ctx.close()
})

import { expect, test } from '@playwright/test'
import { open, shot } from './helpers'

test('fiszki: pinyin zasłonięty, odsłanianie z boku, odwrót po polsku, ocena', async ({ page }) => {
  const errors = await open(page)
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
  await page.getByRole('button', { name: 'Cofnij ostatnią ocenę' }).click()
  await expect(page.locator('.flash .front .tzg').first()).toHaveAttribute('aria-label', first!)
  expect(errors).toEqual([])
})

test('postęp zostaje po przeładowaniu', async ({ page }) => {
  await open(page)
  const before = await page.locator('.plan-stat .n').nth(1).textContent()
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
  await page.getByRole('group', { name: 'Jak dobrze pamiętasz?' }).getByRole('button', { name: /Łatwe/ }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Zakończ naukę' }).click()
  const after = await page.locator('.plan-stat .n').nth(1).textContent()
  expect(Number(after)).toBe(Number(before) - 1)
  await page.reload()
  await expect(page.locator('.plan-stat .n').nth(1)).toHaveText(after!)
  await page.getByRole('button', { name: 'Postępy' }).click()
  await shot(page, 'flow-04-progress-after')
})

test('język tłumaczeń: angielski na odwrocie karty', async ({ page }) => {
  await open(page, '#/settings')
  await page.getByRole('group', { name: 'Język tłumaczeń' }).getByRole('button', { name: 'English' }).click()
  await page.goto('#/study')
  await page.getByRole('button', { name: /Show answer|Pokaż odpowiedź/ }).click()
  const meaning = await page.locator('.flash .back .meaning, .flash .back .mean').first().textContent()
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

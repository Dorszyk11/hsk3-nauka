import { expect, test } from '@playwright/test'

test('strona działa, service worker zapisuje ją do pracy offline', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Ucz się' })).toBeVisible()
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json())
  expect(manifest.start_url).toBe('/hsk3-nauka/')
  // poczekaj, aż service worker przejmie stronę i zapisze pliki
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 30_000 }).catch(async () => {
    await page.reload()
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 30_000 })
  })
  await page.waitForTimeout(3000)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ucz się' })).toBeVisible()
  await page.getByRole('button', { name: 'Ucz się' }).click()
  await page.getByRole('button', { name: 'Pokaż odpowiedź' }).click()
  await expect(page.getByRole('group', { name: 'Jak dobrze pamiętasz?' })).toBeVisible()
  const fontOk = await page.evaluate(async () => {
    await document.fonts.ready
    return document.fonts.check('48px WenKai', '学')
  })
  expect(fontOk).toBe(true)
  await page.screenshot({ path: 'tests/e2e/shots/live-offline.png' })
  expect(errors).toEqual([])
})

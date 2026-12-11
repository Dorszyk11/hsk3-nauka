import { expect, type Page } from '@playwright/test'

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

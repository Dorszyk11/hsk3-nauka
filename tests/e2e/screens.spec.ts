import { expect, test } from '@playwright/test'
import { clippedText, noHorizontalScroll, open, shot } from './helpers'

const ROUTES = ['today', 'ex', 'grammar', 'words', 'progress', 'settings', 'triage', 'study', 'mock', 'ex/gap', 'ex/match', 'ex/read', 'ex/pinyin', 'ex/write', 'ex/order', 'grammar/ba', 'account']

for (const theme of ['light', 'dark'] as const) {
  for (const r of ROUTES) {
    test(`ekran ${r} (${theme}) @small`, async ({ page }, info) => {
      const errors = await open(page, `#/${r}`, { theme })
      await noHorizontalScroll(page)
      expect(await clippedText(page)).toEqual([])
      await shot(page, `${info.project.name}-${theme}-${r.replace('/', '_')}`)
      expect(errors).toEqual([])
    })
  }
}

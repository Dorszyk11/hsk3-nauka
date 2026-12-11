import { defineConfig, devices } from '@playwright/test'

// Sprawdzenie opublikowanej wersji: npx playwright test -c playwright.live.config.ts
export default defineConfig({
  testDir: 'tests/live',
  timeout: 90_000,
  reporter: [['list']],
  use: {
    ...devices['iPhone 15'],
    baseURL: 'https://dorszyk11.github.io/hsk3-nauka/',
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    serviceWorkers: 'allow',
  },
})

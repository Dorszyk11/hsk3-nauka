/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'
import { createStore, get } from 'idb-keyval'
import { dayKey, dueTodayCount, inProgress, lessonLeft, lostStreak, reminderText, streakDays, studiedDays } from './lib/core'
import type { CardRec, DayPlan, ExLog, LogRec, SavedLesson, Settings } from './lib/types'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

const db = createStore('hsk3-nauka', 'kv')

async function summary(): Promise<{ title: string; body: string; count: number }> {
  const now = Date.now()
  const today = dayKey(now)
  const [cards, plan, logs, settings, lesson, lessonsDone, exlog] = await Promise.all([
    get<Record<string, CardRec>>('cards', db),
    get<DayPlan>('plan', db),
    get<LogRec[]>('logs', db),
    get<Settings>('settings', db),
    get<SavedLesson | null>('lesson', db),
    get<{ day: string; n: number }>('lessonsDone', db),
    get<ExLog[]>('exlog', db),
  ])
  const due = cards ? dueTodayCount(cards, now, { genius: !!settings?.genius }) : 0
  const current = inProgress(lesson, today) ? lesson : null
  const running = !!current && !current.rescue
  // to samo liczenie co na ekranie „Dziś”; bez zapisanej liczby słów (starszy plan) zakładamy, że są nowe
  const left = lessonLeft(lessonsDone?.day === today ? lessonsDone.n : 0, running, plan?.words ?? 1, due)
  const days = studiedDays(logs ?? [], exlog ?? [], current)
  return { ...reminderText(left, running, streakDays(days, today), lostStreak(days, today)), count: left }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let custom: { title?: string; body?: string } = {}
      try {
        custom = event.data?.json() ?? {}
      } catch {
        /* zwykły tekst albo brak treści */
      }
      const s = await summary().catch(() => ({ title: 'Czas na chiński 学习', body: 'Otwórz apkę i powtórz słówka.', count: 0 }))
      const nav = self.navigator as unknown as { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
      await (s.count > 0 ? nav.setAppBadge?.(s.count) : nav.clearAppBadge?.())?.catch(() => undefined)
      await self.registration.showNotification(custom.title ?? s.title, {
        body: custom.body ?? s.body,
        icon: 'icons/pwa-192x192.png',
        badge: 'icons/pwa-192x192.png',
        tag: 'daily-reminder',
        data: { url: self.registration.scope },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const c of all) {
        if ('focus' in c) return (c as WindowClient).focus()
      }
      return self.clients.openWindow(self.registration.scope)
    })(),
  )
})

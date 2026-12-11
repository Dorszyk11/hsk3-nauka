// Codzienne przypomnienie (Web Push). Uruchamiane przez .github/workflows/reminder.yml.
// Treść liczy sam telefon (service worker czyta postęp z IndexedDB), więc wysyłamy tylko sygnał.
//
// Sekrety: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTIONS (tablica JSON subskrypcji).
// Godzina: cron odpala się o 17:00 i 18:00 UTC; wysyłamy tylko z tego, który w Warszawie daje 19:00
// (17 UTC latem, 18 UTC zimą). Opóźnienia GitHuba nie powodują więc podwójnych powiadomień.
import * as webpush from 'web-push'

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTIONS, SCHEDULE, FORCE } = process.env

function warsawOffsetHours(date = new Date()) {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Warsaw', timeZoneName: 'shortOffset' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName')?.value // np. "GMT+1"
  return Number(part?.replace('GMT', '') || 1)
}

if (FORCE !== 'true' && SCHEDULE) {
  const utcHour = Number(SCHEDULE.split(' ')[1])
  const wanted = 19 - warsawOffsetHours()
  if (utcHour !== wanted) {
    console.log(`Pomijam: ten cron (${utcHour}:00 UTC) nie wypada o 19:00 w Warszawie.`)
    process.exit(0)
  }
}

let subs = []
try {
  subs = JSON.parse(PUSH_SUBSCRIPTIONS || '[]')
} catch {
  console.error('PUSH_SUBSCRIPTIONS nie jest poprawnym JSON-em.')
  process.exit(1)
}
if (!subs.length) {
  console.log('Brak subskrypcji: przypomnienia nie są jeszcze włączone na telefonie.')
  process.exit(0)
}
if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.error('Brak kluczy VAPID w sekretach repo.')
  process.exit(1)
}

webpush.setVapidDetails('https://dorszyk11.github.io/hsk3-nauka/', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

let failed = 0
for (const [i, sub] of subs.entries()) {
  try {
    const res = await webpush.sendNotification(sub, JSON.stringify({ kind: 'daily' }), { TTL: 6 * 3600, urgency: 'normal' })
    console.log(`#${i + 1}: wysłane (${res.statusCode})`)
  } catch (e) {
    failed++
    const code = e?.statusCode
    console.error(`#${i + 1}: błąd ${code ?? ''} ${code === 404 || code === 410 ? '(subskrypcja wygasła: włącz przypomnienia w apce ponownie i podeślij nowy kod)' : e?.body ?? e}`)
  }
}
if (failed === subs.length) process.exit(1)

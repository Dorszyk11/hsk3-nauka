import { computed, effect, signal } from '@preact/signals'
import { dayKey, dueTodayCount, endOfStudyDay, inProgress, lessonLeft, lostStreak, nextLesson, streakDays, studiedDays } from './core'
import { WORDS } from './data'
import { lessonTopic, newQueue, splitLessons, triageQueue } from './plan'
import { setBadge } from './push'
import { knownCard, review, type Rating } from './srs'
import { PRIO_GROUP, TOPIC_OF, TOPIC_ORDER, topicLabel } from './topics'
import { cards, exlog, hooks, intro, lesson, lessonsDone, loaded, logs, persist, prio, reports, savePlan, settings, triage } from './store'
import type { CardRec, LogRec } from './types'

/** „Teraz”, odświeżane co minutę i po powrocie do apki. */
export const now = signal(Date.now())
if (typeof window !== 'undefined') {
  setInterval(() => (now.value = Date.now()), 60_000)
  document.addEventListener('visibilitychange', () => {
    now.value = Date.now()
    // plakietka na ikonie: czy została lekcja na dziś
    if (document.visibilityState === 'hidden') void setBadge(lessonLeftToday.value)
  })
}

export const today = computed(() => dayKey(now.value))
export const queueNew = computed(() => newQueue(WORDS, cards.value, triage.value, prio.value, TOPIC_ORDER))
export const dueToday = computed(() => dueTodayCount(cards.value, now.value, { genius: settings.value.genius }))
export const triageLeft = computed(() => triageQueue(WORDS, cards.value, triage.value))
/** Lekcja w toku z dzisiejszego dnia nauki (wczorajsza przepada). */
export const currentLesson = computed(() => (inProgress(lesson.value, today.value) ? lesson.value : null))

/** Grupa słowa przy podziale na lekcje: „ucz teraz” albo temat. */
export function groupOf(id: number): string {
  return prio.value.includes(id) ? PRIO_GROUP : (TOPIC_OF.get(id)?.id ?? 'inne')
}

/** Nowe słowa następnej lekcji (jeden temat); puste, gdy zaległości jest tyle, że lekcja będzie z samych powtórek. */
export const nextFresh = computed(() => {
  const g = splitLessons(queueNew.value, groupOf)[0] ?? []
  return nextLesson(g.length, dueToday.value).fresh ? g : []
})
export const nextLessonPlan = computed(() => nextLesson(nextFresh.value.length, dueToday.value))
/** Temat następnej lekcji; pusty, gdy to same powtórki. */
export const nextTopic = computed(() => (nextFresh.value.length ? topicLabel(lessonTopic(nextFresh.value, groupOf)) : ''))
export const hasNextLesson = computed(() => nextLessonPlan.value.fresh + nextLessonPlan.value.reviews > 0)

export const lessonsDoneToday = computed(() => (lessonsDone.value.day === today.value ? lessonsDone.value.n : 0))
/** Cel dnia to jedna lekcja: 1 = jeszcze czeka (także w toku), 0 = zrobiona albo nie ma czego się uczyć. */
export const lessonLeftToday = computed(() =>
  lessonLeft(lessonsDoneToday.value, !!currentLesson.value && !currentLesson.value.rescue, nextLessonPlan.value.fresh, nextLessonPlan.value.reviews),
)

export const studied = computed(() => studiedDays(logs.value, exlog.value, currentLesson.value))
export const streak = computed(() => streakDays(studied.value, today.value))
/** Długość serii, którą można dziś uratować wczorajszą lekcją (0 = nic do ratowania albo nie ma z czego zrobić lekcji). */
export const rescuable = computed(() => (hasNextLesson.value || currentLesson.value?.rescue ? lostStreak(studied.value, today.value) : 0))

let lastPlan = ''
/** Zapis dla service workera (nie zna listy słów): ile nowych słów czeka, czyli czy jest z czego zrobić lekcję. */
export function syncPlan(): void {
  const plan = { words: queueNew.value.length }
  const key = JSON.stringify(plan)
  if (key === lastPlan) return
  lastPlan = key
  void savePlan(plan)
}

// plan odświeża się sam przy każdej zmianie danych (karty z chmury, ustawienia, nowy dzień po powrocie do apki)
effect(() => {
  if (loaded.value) syncPlan()
})

export interface Undo {
  key: string
  prev: CardRec | undefined
  wasNew: boolean
  triageId?: number
  prevTriage?: 'k' | 'u'
}

export function rateCard(key: string, rating: Rating, at = Date.now()): { rec: CardRec; undo: Undo } {
  const prev = cards.value[key]
  const wasNew = !prev
  // nowe słowo wraca następnego dnia nauki, żeby się utrwaliło (FSRS dałby 1–8 dni)
  const first = wasNew && !key.endsWith('p')
  const { rec, log } = review(key, prev, at, rating, first ? { dueBy: endOfStudyDay(at) } : {})
  const next = { ...cards.value, [key]: rec }
  // przy włączonym kierunku PL→汉字 karta odwrotna powstaje przy pierwszej ocenie słowa i czeka do następnego dnia
  if (settings.value.production && !settings.value.genius && !key.endsWith('p') && rec.state === 2 && !next[`${key}p`]) {
    next[`${key}p`] = { ...rec, due: endOfStudyDay(at), state: 0, reps: 0, lapses: 0, scheduled_days: 0, stability: 0, difficulty: 0, learning_steps: 0 }
    delete next[`${key}p`].last_review
  }
  cards.value = next
  logs.value = [...logs.value, log]
  if (wasNew && !key.endsWith('p')) {
    intro.value = { ...intro.value, [dayKey(at)]: (intro.value[dayKey(at)] ?? 0) + 1 }
    if (prio.value.includes(Number(key))) prio.value = prio.value.filter((x) => x !== Number(key))
  }
  void persist('cards', 'logs', 'intro', 'prio')
  syncPlan()
  return { rec, undo: { key, prev, wasNew } }
}

export function undoRate(u: Undo): void {
  const next = { ...cards.value }
  if (u.prev) next[u.key] = u.prev
  else delete next[u.key]
  cards.value = next
  const ls = logs.value.slice()
  for (let i = ls.length - 1; i >= 0; i--) {
    if (ls[i].k === u.key) {
      hooks.logRemoved(ls[i])
      ls.splice(i, 1)
      break
    }
  }
  logs.value = ls
  if (u.wasNew && !u.key.endsWith('p')) {
    const d = today.value
    intro.value = { ...intro.value, [d]: Math.max(0, (intro.value[d] ?? 1) - 1) }
  }
  if (u.triageId !== undefined) {
    const t = { ...triage.value }
    if (u.prevTriage) t[u.triageId] = u.prevTriage
    else delete t[u.triageId]
    triage.value = t
  }
  void persist('cards', 'logs', 'intro', 'triage')
  syncPlan()
}

/** Szybki przegląd HSK 1–2: „znam” = od razu w powtórkach, „nie znam” = na początek kolejki nowych słów. */
export function triageMark(id: number, known: boolean, at = Date.now()): Undo {
  const key = String(id)
  const prev = cards.value[key]
  const prevTriage = triage.value[id]
  triage.value = { ...triage.value, [id]: known ? 'k' : 'u' }
  if (known) {
    const rec = knownCard(at)
    cards.value = { ...cards.value, [key]: rec }
    const log: LogRec = { t: at, k: key, r: 4, s: 0, i: rec.scheduled_days, tr: 1 }
    logs.value = [...logs.value, log]
  }
  void persist('cards', 'logs', 'triage')
  syncPlan()
  return { key, prev, wasNew: false, triageId: id, prevTriage }
}

export function undoTriage(u: Undo): void {
  const t = { ...triage.value }
  if (u.prevTriage) t[u.triageId!] = u.prevTriage
  else delete t[u.triageId!]
  triage.value = t
  if (!u.prev && cards.value[u.key]) {
    const next = { ...cards.value }
    delete next[u.key]
    cards.value = next
    const ls = logs.value.slice()
    for (let i = ls.length - 1; i >= 0; i--) {
      if (ls[i].k === u.key && ls[i].tr) {
        hooks.logRemoved(ls[i])
        ls.splice(i, 1)
        break
      }
    }
    logs.value = ls
  }
  void persist('cards', 'logs', 'triage')
  syncPlan()
}

/** Z listy słów: „ucz się teraz” = na sam początek kolejki nowych. */
export function learnNow(id: number): void {
  if (cards.value[String(id)]) return
  prio.value = [id, ...prio.value.filter((x) => x !== id)]
  void persist('prio')
  syncPlan()
}

export function resetWord(id: number): void {
  const next = { ...cards.value }
  delete next[String(id)]
  delete next[`${id}p`]
  cards.value = next
  const t = { ...triage.value }
  delete t[id]
  triage.value = t
  void persist('cards', 'triage')
  syncPlan()
}

export function logExercise(kind: string, ok: number, n: number): void {
  exlog.value = [...exlog.value, { t: Date.now(), kind, ok, n }]
  void persist('exlog')
}

export function addReport(ref: string, text: string, note: string): void {
  reports.value = [...reports.value, { t: Date.now(), ref, text, note }]
  void persist('reports')
}

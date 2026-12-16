import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { WORD_BY_ID, WORDS } from '../lib/data'
import { makeCtx, practiceItems, varyStep } from '../lib/drills'
import { go } from '../lib/router'
import { buildQueue, dropUnknown, freshenQueue, lessonUnits, relearnStep, reviewRating, scheduleStep, type QItem } from '../lib/session'
import { gradeRating } from '../lib/learn'
import { intervalLabel, preview, RATINGS, type Rating } from '../lib/srs'
import { cards, finishLesson, saveLesson, settings } from '../lib/store'
import { addReport, currentLesson, groupOf, lessonLeftToday, nextFresh, nextLessonPlan, now as clock, rateCard, rescuable, streak, syncPlan, today, undoRate, type Undo } from '../lib/actions'
import { lessonTopic } from '../lib/plan'
import { TOPIC_OF, TOPICS, topicLabel } from '../lib/topics'
import { speak } from '../lib/tts'
import { PenMark, Ruby, Sheet, SpeakBtn, Tianzige, toast, tr } from '../components/bits'
import { GoalBar } from '../components/goal'
import { IClose, IFlag, IUndo } from '../components/icons'
import type { SavedLesson, Word } from '../lib/types'
import { addDays, daysOf, plural, practiceCount } from '../lib/core'
import { BuildCard, ChoiceCard, IntroCard, levelTag, PinyinSlot, TypeCard } from './StudySteps'
import { GapCard, MeaningCard, OrderCard, PairsCard, PinyinCard } from './DrillCards'

const LABELS: Record<Rating, string> = { 1: 'Nie wiem', 2: 'Trudne', 3: 'Dobrze', 4: 'Łatwe' }
const PEN: Record<Rating, 'bad' | 'half' | 'ok'> = { 1: 'bad', 2: 'half', 3: 'ok', 4: 'ok' }

let seq = 0

/** Dzisiejsza lekcja, dodatkowa (po celu) albo za wczoraj (ratowanie serii). */
export type Mode = 'today' | 'extra' | 'rescue'

const known = (id: number) => WORD_BY_ID.has(id)

/**
 * Lekcja z dzisiaj, która jeszcze trwa (wraca do tej samej karty), albo nowa według `nextLessonPlan`: do 5 nowych słów
 * z jednego tematu i do 15 powtórek. Każda następna lekcja bierze kolejną porcję, więc wczorajsza i dzisiejsza to
 * dwie różne lekcje. Po zrobionej dzisiejszej lekcji kolejne są tylko na życzenie (`extra`, `rescue`).
 */
function startLesson(mode: Mode): { id: number; lesson: SavedLesson } {
  clock.value = Date.now()
  const now = clock.value
  const day = today.value
  const saved = currentLesson.value
  if (saved) {
    const queue = dropUnknown(freshenQueue(saved.queue, cards.value, now), known)
    if (queue.length) {
      const l = { ...saved, queue }
      void saveLesson(l)
      return { id: ++seq, lesson: l }
    }
    void saveLesson(null)
  }
  const rescue = mode === 'rescue' && rescuable.value > 0
  const on = rescue || mode === 'extra' || lessonLeftToday.value > 0
  const genius = settings.value.genius
  const fresh = on ? nextFresh.value : []
  const topic = fresh.length ? lessonTopic(fresh, groupOf) : undefined
  // tylko karty słów z listy (karta usuniętego słowa nie może wywrócić lekcji)
  const all = Object.fromEntries(Object.entries(cards.value).filter(([k]) => known(parseInt(k, 10))))
  const ctx = makeCtx(WORDS, (id) => !!all[String(id)])
  const vary = (q: QItem) => varyStep(q, WORD_BY_ID.get(q.wordId)!, ctx, Math.random, genius)
  const base = buildQueue(on ? all : {}, fresh, now, { genius, maxReviews: nextLessonPlan.value.reviews, vary })
  const inLesson = new Set(base.map((q) => q.wordId))
  const extraItems = genius ? [] : practiceItems(practicePool(topic, inLesson), ctx, practiceCount(fresh.length), Math.random)
  const queue = dropUnknown([...base, ...extraItems], known)
  const l: SavedLesson = { day, queue, goal: lessonUnits(queue), units: 0, stats: { reviews: 0, fresh: 0, ok: 0 }, learned: [] }
  if (topic) l.topic = topic
  if (rescue) l.rescue = { day: addDays(day, -1), from: now }
  void saveLesson(queue.length ? l : null)
  syncPlan()
  return { id: ++seq, lesson: l }
}

/**
 * Słowa do zadań utrwalających: poznane wcześniej (z kartą), spoza tej lekcji; najpierw z tego samego tematu,
 * potem ostatnio powtarzane.
 */
function practicePool(topic: string | undefined, inLesson: Set<number>): Word[] {
  const all = cards.value
  const base = (id: string | undefined) => id?.replace(/-\d+$/, '')
  const t = base(topic)
  return WORDS.filter((w) => all[String(w.id)] && !inLesson.has(w.id))
    .map((w) => ({ w, same: base(TOPIC_OF.get(w.id)?.id) === t ? 1 : 0, last: all[String(w.id)].last_review ?? 0 }))
    .sort((a, b) => b.same - a.same || b.last - a.last)
    .map((x) => x.w)
}

export function Study({ mode = 'today' }: { mode?: Mode }) {
  const [run, setRun] = useState(() => startLesson(mode))
  return <Lesson key={run.id} init={run.lesson} onNext={(m) => setRun(startLesson(m))} />
}

function Lesson({ init, onNext }: { init: SavedLesson; onNext: (mode: Mode) => void }) {
  const [st, setSt] = useState(init)
  const [flipped, setFlipped] = useState(false)
  const [showPy, setShowPy] = useState(settings.value.pinyinOpen)
  const [showExPy, setShowExPy] = useState(false)
  const [mark, setMark] = useState<Rating | null>(null)
  const [undos, setUndos] = useState<{ st: SavedLesson; u?: Undo }[]>([])
  const [report, setReport] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cardKey, setCardKey] = useState(0)
  const finished = useRef(false)
  const item = st.queue[0]
  const rest = st.queue.slice(1)
  const word = item ? WORD_BY_ID.get(item.wordId) : undefined
  const isProd = item?.dir === 'p'
  const genius = settings.value.genius

  const intervals = useMemo(() => (item ? preview(cards.value[item.key], Date.now()) : null), [item?.key, cardKey])

  const flip = () => {
    if (flipped || !word) return
    setFlipped(true)
    setShowPy(true)
    if (settings.value.autoSpeak) speak(word.h, settings.value.speechRate)
  }

  /** Następny stan lekcji: zapis na urządzeniu po każdej karcie, a po ostatniej licznik lekcji dnia +1. */
  const commit = (next: SavedLesson, u?: Undo) => {
    setUndos((us) => [...us.slice(-9), { st, u }])
    setSt(next)
    if (next.queue.length) void saveLesson(next)
    else if (!finished.current) {
      finished.current = true
      void finishLesson(next)
    }
    syncPlan()
    setMark(null)
    setFlipped(false)
    setShowPy(settings.value.pinyinOpen)
    setShowExPy(false)
    setCardKey((k) => k + 1)
    setBusy(false)
  }

  /** Dobra odpowiedź: pasek +1 (pomyłka nie dodaje i nie cofa). */
  const pass = (queue: QItem[]): SavedLesson => ({ ...st, queue, units: Math.min(st.goal, st.units + 1) })

  /** Ocena fiszki (albo wpisywania przy powtórce w trybie geniusz). „Nie wiem” = słowo wraca, aż będzie dobrze. */
  const rateReview = (r: Rating, animate: boolean) => {
    if (!item || busy) return
    setBusy(true)
    const { undo } = rateCard(item.key, r)
    const stats = { ...st.stats, reviews: st.stats.reviews + 1, ok: st.stats.ok + (r > 1 ? 1 : 0) }
    const next: SavedLesson =
      r === 1
        ? { ...st, stats, queue: scheduleStep(rest, { ...item, rated: true, miss: item.miss + 1 }, relearnStep(item, genius)) }
        : { ...pass(rest), stats }
    if (!animate) return commit(next, undo)
    setMark(r)
    setTimeout(() => commit(next, undo), 420)
  }

  const rate = (r: Rating) => {
    if (flipped) rateReview(r, true)
  }

  /**
   * Krok nowego słowa albo powtórka jako ćwiczenie. Zła odpowiedź: ten sam krok wraca kilka kart dalej, aż będzie
   * dobrze. Powtórka dostaje ocenę FSRS przy pierwszej odpowiedzi; nowe słowo po zaliczeniu kroku 3.
   */
  const stepDone = (ok: boolean, hinted = false) => {
    if (!item || busy) return
    const cur: QItem = { ...item, miss: item.miss + (ok ? 0 : 1), hinted: item.hinted || hinted }
    // zadanie utrwalające: bez oceny FSRS, zła odpowiedź wraca tym samym zadaniem
    if (item.practice) return commit(ok ? pass(rest) : { ...st, queue: scheduleStep(rest, cur, item.step) })
    if (!item.isNew) {
      let u: Undo | undefined
      let stats = st.stats
      if (!item.rated) {
        u = rateCard(item.key, reviewRating(item.step, ok, hinted)).undo
        stats = { ...stats, reviews: stats.reviews + 1, ok: stats.ok + (ok ? 1 : 0) }
      }
      if (!ok) return commit({ ...st, stats, queue: scheduleStep(rest, { ...cur, rated: true }, item.step) }, u)
      return commit({ ...pass(rest), stats }, u)
    }
    if (!ok) return commit({ ...st, queue: scheduleStep(rest, cur, item.step) })
    if (item.step === 'intro' || item.step === 'choice') return commit(pass(scheduleStep(rest, cur, item.step === 'intro' ? 'choice' : 'build')))
    const { undo } = rateCard(item.key, gradeRating(cur.miss, !!cur.hinted))
    // zaliczone słowo nie wraca w tej lekcji: przeszło trzy kroki, wróci jutro
    commit({ ...pass(rest), stats: { ...st.stats, fresh: st.stats.fresh + 1 }, learned: [...st.learned, item.wordId] }, undo)
  }

  const undo = () => {
    const last = undos[undos.length - 1]
    if (!last || busy) return
    if (last.u) undoRate(last.u)
    setUndos(undos.slice(0, -1))
    setSt(last.st)
    void saveLesson(last.st)
    // przy zwykłej fiszce wracamy do odwróconej karty, żeby od razu ocenić ponownie
    setFlipped(last.st.queue[0]?.step === 'review' && !genius)
    setMark(null)
    setCardKey((k) => k + 1)
  }

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keyRef.current = (e: KeyboardEvent) => {
    if (report || !item || item.step !== 'review' || genius) return
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      flip()
    } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) rate(Number(e.key) as Rating)
    else if (e.key.toLowerCase() === 'p') setShowPy((v) => !v)
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // apka została otwarta na lekcji przez noc (iOS trzyma ją w pamięci): nowy dzień nauki = nowa lekcja,
  // inaczej wczorajsza lekcja liczyłaby się do wczoraj
  const day = today.value
  useEffect(() => {
    if (day !== st.day && st.queue.length) onNext('today')
  }, [day])

  if (!item || !word) return <LessonEnd st={st} onNext={onNext} />

  const meaning = tr(word)
  const other = settings.value.lang === 'en' ? word.pl : word.en

  const top = (
    <div class="study-top">
      <button class="icon-btn" aria-label="Zakończ lekcję" onClick={() => go('/today')}>
        <IClose />
      </button>
      <div class="lesson-bar" role="progressbar" aria-label="Postęp lekcji" aria-valuemin={0} aria-valuemax={st.goal} aria-valuenow={st.units}>
        {st.units > 0 && <i style={{ width: `${(st.units / Math.max(1, st.goal)) * 100}%` }} />}
      </div>
      <button class="icon-btn" aria-label="Cofnij ostatnią odpowiedź" disabled={!undos.length} onClick={undo} style={{ opacity: undos.length ? 1 : 0.3 }}>
        <IUndo />
      </button>
      {(st.rescue || st.topic) && <div class="lesson-topic">{[st.rescue && 'Wczorajsza lekcja', st.topic && topicLabel(st.topic)].filter(Boolean).join(' · ')}</div>}
    </div>
  )

  const reportSheet = report && (
    <ReportSheet
      word={word}
      onClose={() => setReport(false)}
      onSend={(note) => {
        addReport(`word:${word.id}`, `${word.h} · ${word.p} · ${word.pl}`, note)
        setReport(false)
        toast('Zapisane. Zgłoszenie trafi do kopii zapasowej.')
      }}
    />
  )

  if (item.step !== 'review' || genius) {
    let body
    if (item.step === 'intro') body = <IntroCard key={cardKey} word={word} onNext={() => stepDone(true)} onReport={() => setReport(true)} />
    else if (item.step === 'choice') body = <ChoiceCard key={cardKey} word={word} fresh={item.isNew} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'build')
      body = genius ? (
        <TypeCard key={cardKey} word={word} mode="new" fresh={item.isNew} onDone={(ok, hinted) => stepDone(ok, hinted)} />
      ) : (
        <BuildCard key={cardKey} word={word} fresh={item.isNew} onDone={(ok) => stepDone(ok)} />
      )
    else if (item.step === 'pinyin') body = <PinyinCard key={cardKey} word={word} practice={item.practice} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'gap') body = <GapCard key={cardKey} word={word} practice={item.practice} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'order') body = <OrderCard key={cardKey} word={word} practice={item.practice} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'meaning') body = <MeaningCard key={cardKey} word={word} practice={item.practice} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'pairs') body = <PairsCard key={cardKey} ids={item.ids ?? [item.wordId]} onDone={(ok) => stepDone(ok)} />
    else body = <TypeCard key={cardKey} word={word} mode="review" intervals={intervals} onRate={(r) => rateReview(r, false)} />
    return (
      <main class="screen full fit">
        {top}
        {body}
        {reportSheet}
      </main>
    )
  }

  return (
    <main class="screen full">
      {top}

      <div class="flash-wrap">
        <div
          key={cardKey}
          class={`flash slide-in ${flipped ? 'flipped' : ''}`}
          onClick={flip}
          role="group"
          aria-label={flipped ? 'Odpowiedź' : 'Pytanie: stuknij, aby odwrócić'}
        >
          {/* PRZÓD */}
          <section class="face front" aria-hidden={flipped}>
            <div class="face-tags">
              <span class="tag">{levelTag(word)}</span>
              {isProd && <span class="tag">jak to napisać?</span>}
            </div>
            {isProd ? (
              <div class="front-main">
                <div class="front-meaning">{meaning}</div>
                <p class="hint">Przypomnij sobie znak i pinyin, potem odwróć kartę.</p>
              </div>
            ) : (
              <div class="front-main">
                <Tianzige text={word.h} />
                <PinyinSlot text={word.p} show={showPy} onSet={setShowPy} />
                <p class="hint">Stuknij kartę, żeby zobaczyć znaczenie</p>
              </div>
            )}
          </section>

          {/* TYŁ */}
          <section class="face back" aria-hidden={!flipped}>
            <div class="face-tags">
              <span class="tag">{levelTag(word)}</span>
              <span style={{ flex: 1 }} />
              <button
                class="icon-btn"
                aria-label="Zgłoś błąd w tej karcie"
                onClick={(e) => {
                  e.stopPropagation()
                  setReport(true)
                }}
                style={{ width: '36px', height: '36px' }}
              >
                <IFlag />
              </button>
            </div>
            {isProd && (
              <div style={{ marginTop: '8px' }}>
                <Tianzige text={word.h} size={word.h.length > 2 ? 70 : 92} />
              </div>
            )}
            <div class="back-head">
              {!isProd && <span class="big" lang="zh-CN">{word.h}</span>}
              <span class="py-text">{word.p}</span>
              <span class="spacer" />
              <SpeakBtn text={word.h} />
            </div>
            <div class="rule" />
            <div class={`meaning ${meaning.length > 70 ? 'longer' : meaning.length > 36 ? 'long' : ''}`}>{meaning}</div>
            <div class="meaning-alt" lang={settings.value.lang === 'en' ? 'pl' : 'en'}>
              {other}
            </div>
            {word.ex && (
              <div class="example" onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span class="label">例句</span>
                  <span style={{ flex: 1 }} />
                  <button class="text-btn" style={{ minHeight: '36px', padding: '4px 6px', fontSize: '14px' }} onClick={() => setShowExPy((v) => !v)}>
                    {showExPy ? 'Ukryj pinyin' : 'Pinyin'}
                  </button>
                  <SpeakBtn text={word.ex.t.join('')} label="Przeczytaj zdanie" />
                </div>
                <Ruby seg={word.ex} show={showExPy} target={word.h} />
                <div class="tr">{tr(word.ex)}</div>
              </div>
            )}
          </section>
          {mark && <PenMark kind={PEN[mark]} />}
        </div>
      </div>

      <div class="answer-bar">
        {flipped ? (
          <div class="rate" role="group" aria-label="Jak dobrze pamiętasz?">
            {RATINGS.map((r) => (
              <button key={r} class={`r${r}`} onClick={() => rate(r)} disabled={busy}>
                {LABELS[r]}
                <small>{intervals ? intervalLabel(intervals[r]) : ''}</small>
              </button>
            ))}
          </div>
        ) : (
          <button class="btn primary block" style={{ minHeight: '64px' }} onClick={flip}>
            Pokaż odpowiedź
          </button>
        )}
      </div>

      {reportSheet}
    </main>
  )
}

/** Koniec lekcji: nowe słowa z tej lekcji, wynik powtórek, cel dnia albo uratowana seria. */
function LessonEnd({ st, onNext }: { st: SavedLesson; onNext: (mode: Mode) => void }) {
  const left = lessonLeftToday.value
  const lost = rescuable.value
  const days = streak.value
  if (st.goal === 0) {
    return (
      <main class="screen full">
        <div class="bar">
          <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/today')}>
            <IClose />
          </button>
          <span class="title">Lekcja</span>
          <span style={{ width: '44px' }} />
        </div>
        <div class="empty" style={{ flex: 1 }}>
          <span class="han">好</span>
          <h2 style={{ margin: '0 0 8px' }}>Na dziś nic więcej</h2>
          <p>Dzisiejsza lekcja zrobiona. Kolejne słowa czekają na jutro.</p>
        </div>
        <div class="stack">
          <button class="btn primary block" onClick={() => go('/today')}>
            Wróć do „Dziś”
          </button>
        </div>
      </main>
    )
  }
  const words = st.learned.map((id) => WORD_BY_ID.get(id)).filter((w): w is Word => !!w)
  const { reviews, ok } = st.stats
  const topic = TOPICS.find((t) => t.id === st.topic)
  const topicKnown = topic ? topic.words.filter((id) => cards.value[String(id)]).length : 0
  return (
    <main class="screen full fit">
      <div class="bar">
        <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/today')}>
          <IClose />
        </button>
        <span class="title">Lekcja zrobiona</span>
        <span style={{ width: '44px' }} />
      </div>
      <div class="lesson-end">
        <span class="han" aria-hidden="true">
          好
        </span>
        <h2>{st.rescue ? 'Seria uratowana' : 'Cel na dziś zrobiony'}</h2>
        {!st.rescue && <GoalBar fill={1} />}
        <p class="muted">
          {days > 0 && `${days} ${plural(days, 'dzień', 'dni', 'dni')} nauki z rzędu. `}
          {left > 0 ? 'Została jeszcze dzisiejsza lekcja.' : lost > 0 ? `Zrób jeszcze wczorajszą lekcję, a uratujesz serię ${daysOf(lost)}.` : 'Kolejne słowa jutro.'}
        </p>
        {topic && (
          <p class="topic-progress">
            Temat „{topic.pl}”: {topicKnown === topic.words.length ? 'wszystkie słowa poznane' : `poznane ${topicKnown} z ${topic.words.length} słów`}
          </p>
        )}
        {words.length > 0 && (
          <section class="learned" aria-label="Nowe słowa z tej lekcji">
            <h3>
              {words.length} {plural(words.length, 'nowe słowo', 'nowe słowa', 'nowych słów')} · wrócą jutro
            </h3>
            {words.map((w) => (
              <div class="learned-row" key={w.id}>
                <span class="h" lang="zh-CN">
                  {w.h}
                </span>
                <span class="p">{w.p}</span>
                <span class="m">{tr(w)}</span>
              </div>
            ))}
          </section>
        )}
        {reviews > 0 && (
          <p class="muted">
            {reviews} {plural(reviews, 'powtórka', 'powtórki', 'powtórek')}, za pierwszym razem dobrze {Math.round((ok / reviews) * 100)}%.
          </p>
        )}
      </div>
      <div class="stack">
        {left > 0 || lost > 0 ? (
          <>
            <button class="btn primary block" onClick={() => onNext(left > 0 ? 'today' : 'rescue')}>
              {left > 0 ? 'Dzisiejsza lekcja' : 'Zrób wczorajszą lekcję'}
            </button>
            <button class="btn ghost block" onClick={() => go('/today')}>
              Na razie wystarczy
            </button>
          </>
        ) : (
          <>
            <button class="btn primary block" onClick={() => go('/today')}>
              Wróć do „Dziś”
            </button>
            <button class="btn ghost block" onClick={() => go('/ex')}>
              Ćwiczenia egzaminacyjne
            </button>
          </>
        )}
      </div>
    </main>
  )
}

function ReportSheet({ word, onClose, onSend }: { word: Word; onClose: () => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <Sheet onClose={onClose} label="Zgłoś błąd">
      <h2 style={{ margin: '4px 0 6px' }}>Coś jest nie tak?</h2>
      <p class="muted" style={{ marginTop: 0 }}>
        {word.h} · {word.p}. Opisz, co poprawić: tłumaczenie, pinyin albo zdanie.
      </p>
      <textarea
        class="write"
        style={{ fontFamily: 'var(--f-ui)', fontSize: '17px' }}
        value={note}
        placeholder="np. złe tłumaczenie zdania"
        onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
      />
      <div class="row-gap" style={{ marginTop: '12px' }}>
        <button class="btn ghost" onClick={onClose}>
          Anuluj
        </button>
        <button class="btn primary" onClick={() => onSend(note.trim())} disabled={!note.trim()}>
          Zapisz zgłoszenie
        </button>
      </div>
    </Sheet>
  )
}

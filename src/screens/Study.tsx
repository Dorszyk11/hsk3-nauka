import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { WORD_BY_ID } from '../lib/data'
import { go } from '../lib/router'
import { buildQueue, requeue, scheduleStep, type QItem } from '../lib/session'
import { gradeRating } from '../lib/learn'
import { intervalLabel, preview, RATINGS, type Rating } from '../lib/srs'
import { cards, settings } from '../lib/store'
import { addReport, newLeft, queueNew, rateCard, undoRate, type Undo } from '../lib/actions'
import { speak } from '../lib/tts'
import { PenMark, Ruby, Sheet, SpeakBtn, Tianzige, toast, tr } from '../components/bits'
import { IClose, IFlag, IUndo } from '../components/icons'
import type { Word } from '../lib/types'
import { plural } from '../lib/core'
import { BuildCard, ChoiceCard, IntroCard, levelTag, PinyinSlot, TypeCard } from './StudySteps'

const LABELS: Record<Rating, string> = { 1: 'Nie wiem', 2: 'Trudne', 3: 'Dobrze', 4: 'Łatwe' }
const PEN: Record<Rating, 'bad' | 'half' | 'ok'> = { 1: 'bad', 2: 'half', 3: 'ok', 4: 'ok' }

export function Study({ extra = false }: { extra?: boolean }) {
  const [queue, setQueue] = useState<QItem[]>(() => {
    const now = Date.now()
    const fresh = queueNew.value.slice(0, extra ? 5 : newLeft.value)
    return buildQueue(extra ? {} : cards.value, fresh, now, { genius: settings.value.genius })
  })
  // nowe słowo to trzy kroki: poznanie, wybór z 4, kafelki (albo wpisanie)
  const [total] = useState(() => queue.length + 2 * queue.filter((q) => q.isNew).length)
  const [done, setDone] = useState(0)
  const [stats, setStats] = useState({ reviews: 0, fresh: 0, ok: 0 })
  const [flipped, setFlipped] = useState(false)
  const [showPy, setShowPy] = useState(settings.value.pinyinOpen)
  const [showExPy, setShowExPy] = useState(false)
  const [mark, setMark] = useState<Rating | null>(null)
  const [undos, setUndos] = useState<{ u?: Undo; r?: Rating; item: QItem; queue: QItem[] }[]>([])
  const [report, setReport] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cardKey, setCardKey] = useState(0)
  const item = queue[0]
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

  const showNext = (next: QItem[]) => {
    setMark(null)
    setFlipped(false)
    setShowPy(settings.value.pinyinOpen)
    setShowExPy(false)
    setQueue(next)
    setDone((d) => d + 1)
    setCardKey((k) => k + 1)
    setBusy(false)
  }

  /** Ocena powtórki: z fiszki (po odwróceniu, z animacją) albo z karty wpisywania. */
  const rateReview = (r: Rating, animate: boolean) => {
    if (!item || busy) return
    setBusy(true)
    const { rec, undo } = rateCard(item.key, r)
    setStats((s) => ({ reviews: s.reviews + 1, fresh: s.fresh, ok: s.ok + (r > 1 ? 1 : 0) }))
    const rest = requeue(queue.slice(1), item, rec, Date.now())
    setUndos((u) => [...u.slice(-9), { u: undo, r, item, queue }])
    if (!animate) return showNext(rest)
    setMark(r)
    setTimeout(() => showNext(rest), 420)
  }

  const rate = (r: Rating) => {
    if (flipped) rateReview(r, true)
  }

  /** Krok nowego słowa: pomyłka powtarza krok później, zaliczony krok 3 tworzy kartę FSRS. */
  const stepDone = (ok: boolean, hinted = false) => {
    if (!item || busy) return
    const rest = queue.slice(1)
    const cur: QItem = { ...item, miss: item.miss + (ok ? 0 : 1), hinted: item.hinted || hinted }
    if (!ok) {
      setUndos((u) => [...u.slice(-9), { item, queue }])
      return showNext(scheduleStep(rest, cur, item.step))
    }
    if (item.step === 'intro' || item.step === 'choice') {
      setUndos((u) => [...u.slice(-9), { item, queue }])
      return showNext(scheduleStep(rest, cur, item.step === 'intro' ? 'choice' : 'build'))
    }
    const r = gradeRating(cur.miss, !!cur.hinted)
    const { undo } = rateCard(item.key, r)
    setStats((s) => ({ reviews: s.reviews, fresh: s.fresh + 1, ok: s.ok + 1 }))
    setUndos((u) => [...u.slice(-9), { u: undo, r, item, queue }])
    // zaliczone słowo nie wraca w tej sesji: przeszło już trzy kroki
    showNext(rest)
  }

  const undo = () => {
    const last = undos[undos.length - 1]
    if (!last || busy) return
    if (last.u) {
      undoRate(last.u)
      const fresh = last.item.step !== 'review'
      setStats((s) => ({
        reviews: s.reviews - (fresh ? 0 : 1),
        fresh: s.fresh - (fresh ? 1 : 0),
        ok: s.ok - ((last.r ?? 1) > 1 ? 1 : 0),
      }))
    }
    setUndos(undos.slice(0, -1))
    setQueue(last.queue)
    setDone((d) => Math.max(0, d - 1))
    // przy zwykłej fiszce wracamy do odwróconej karty, żeby od razu ocenić ponownie
    setFlipped(last.item.step === 'review' && !genius)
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

  if (!item || !word) {
    return (
      <main class="screen full">
        <div class="bar">
          <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/today')}>
            <IClose />
          </button>
          <span class="title">Koniec sesji</span>
          <span style={{ width: '44px' }} />
        </div>
        <div class="empty" style={{ flex: 1 }}>
          <span class="han">好</span>
          <h2 style={{ margin: '0 0 8px' }}>{total === 0 ? 'Nic do powtórki' : 'Na dziś gotowe'}</h2>
          {total > 0 && (
            <p>
              {stats.reviews} {plural(stats.reviews, 'powtórka', 'powtórki', 'powtórek')}, {stats.fresh}{' '}
              {plural(stats.fresh, 'nowe słowo', 'nowe słowa', 'nowych słów')}
              {stats.reviews + stats.fresh > 0 && `, pamiętane ${Math.round((stats.ok / Math.max(1, stats.reviews + stats.fresh)) * 100)}%`}.
            </p>
          )}
        </div>
        <div class="stack">
          <button class="btn primary block" onClick={() => go('/ex')}>
            Ćwiczenia egzaminacyjne
          </button>
          <button class="btn ghost block" onClick={() => go('/today')}>
            Wróć do „Dziś”
          </button>
        </div>
      </main>
    )
  }

  const meaning = tr(word)
  const other = settings.value.lang === 'en' ? word.pl : word.en

  const top = (
    <>
      <div class="study-top">
        <button class="icon-btn" aria-label="Zakończ naukę" onClick={() => go('/today')}>
          <IClose />
        </button>
        <span class="count">
          {done + 1} / {Math.max(total, done + queue.length)}
        </span>
        <button class="icon-btn" aria-label="Cofnij ostatnią ocenę" disabled={!undos.length} onClick={undo} style={{ opacity: undos.length ? 1 : 0.3 }}>
          <IUndo />
        </button>
      </div>
      <div class="progress" aria-hidden="true">
        <i style={{ width: `${(done / Math.max(1, done + queue.length)) * 100}%` }} />
      </div>
    </>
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
    else if (item.step === 'choice') body = <ChoiceCard key={cardKey} word={word} onDone={(ok) => stepDone(ok)} />
    else if (item.step === 'build')
      body = genius ? (
        <TypeCard key={cardKey} word={word} mode="new" onDone={(ok, hinted) => stepDone(ok, hinted)} />
      ) : (
        <BuildCard key={cardKey} word={word} onDone={(ok) => stepDone(ok)} />
      )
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
              {item.isNew && <span class="tag jade">nowe</span>}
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

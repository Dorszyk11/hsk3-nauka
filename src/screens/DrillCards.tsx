// Karty nowych zadań w lekcji (jak w Duolingo / HelloChinese): wybierz pinyin, uzupełnij zdanie, ułóż zdanie,
// co znaczy to zdanie, dopasuj pary. Dobra odpowiedź przechodzi dalej sama (ułóż zdanie: po „Dalej”),
// zła pokazuje poprawną i czeka na „Dalej”; lekcja zwraca wtedy to zadanie później.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { WORD_BY_ID, WORDS } from '../lib/data'
import { gapChoices, meaningChoices, pinyinOptions } from '../lib/drills'
import { checkOrder, orderItem, splitAt } from '../lib/exercises'
import { shuffle } from '../lib/random'
import { cards, settings } from '../lib/store'
import { speak } from '../lib/tts'
import { GapSentence, Ruby, SpeakBtn, Tianzige, tr } from '../components/bits'
import type { Word } from '../lib/types'
import { ChoiceCard, sayWord, Tags } from './StudySteps'

type Done = (ok: boolean) => void

function saySentence(w: Word) {
  if (settings.value.autoSpeak && w.ex) speak(w.ex.t.join(''), settings.value.speechRate)
}

/** `onDone` najwyżej raz (szybkie podwójne stuknięcie nie przeskakuje następnego zadania). */
function useOnce(onDone: Done): Done {
  const fired = useRef(false)
  return (ok) => {
    if (fired.current) return
    fired.current = true
    onDone(ok)
  }
}

/** Dobra odpowiedź: dalej po chwili. */
function useAutoNext(ok: boolean | null, done: Done, ms = 700) {
  useEffect(() => {
    if (ok !== true) return
    const t = setTimeout(() => done(true), ms)
    return () => clearTimeout(t)
  }, [ok])
}

function Next({ onClick }: { onClick: () => void }) {
  return (
    <button class="btn primary block" style={{ marginTop: '10px', minHeight: '56px' }} onClick={onClick}>
      Dalej
    </button>
  )
}

function PyToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button class="text-btn" style={{ minHeight: '36px', padding: '4px 6px', fontSize: '14px' }} onClick={() => set(!on)}>
      {on ? 'Ukryj pinyin' : 'Pinyin'}
    </button>
  )
}

function size(h: string): number {
  const n = [...h].length
  return n <= 1 ? 116 : n === 2 ? 96 : n === 3 ? 76 : 60
}

/* ——— Wybierz pinyin ——— */

export function PinyinCard({ word, practice = false, onDone }: { word: Word; practice?: boolean; onDone: Done }) {
  const opts = useMemo(() => pinyinOptions(word, WORDS, Math.random), [word.id])
  const [pick, setPick] = useState<number | null>(null)
  const done = useOnce(onDone)
  const ok = pick === null || !opts ? null : opts[pick] === word.p
  useEffect(() => {
    if (pick !== null) sayWord(word)
  }, [pick])
  useAutoNext(ok, done)
  if (!opts) return <ChoiceCard word={word} fresh={false} practice={practice} onDone={onDone} />
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="pinyin" data-word-id={word.id}>
          <Tags word={word} isNew={false} practice={practice} task="jak to się czyta?" />
          <div class="front-main">
            <Tianzige text={word.h} size={size(word.h)} />
            {/* znaczenie od razu: rozstrzyga znaki o kilku wymowach (好 hǎo „dobry” / hào w 爱好) */}
            <div class="drill-meaning">{tr(word)}</div>
          </div>
        </div>
      </div>
      <div class="answer-bar">
        <div class="choices two" role="group" aria-label="Jak to się czyta?">
          {opts.map((o, k) => {
            const cls = pick === null ? '' : o === word.p ? 'ok' : k === pick ? 'bad' : 'used'
            return (
              <button key={o} class={`choice py-opt ${cls}`} disabled={pick !== null} onClick={() => setPick(k)}>
                {o}
              </button>
            )
          })}
        </div>
        {ok === false && <Next onClick={() => done(false)} />}
      </div>
    </>
  )
}

/* ——— Uzupełnij zdanie ——— */

export function GapCard({ word, practice = false, onDone }: { word: Word; practice?: boolean; onDone: Done }) {
  const opts = useMemo(() => {
    const pool = WORDS.filter((w) => w.l <= 2 || cards.value[String(w.id)])
    return gapChoices(word, pool, Math.random)
  }, [word.id])
  const [pick, setPick] = useState<number | null>(null)
  const [showPy, setShowPy] = useState(false)
  const done = useOnce(onDone)
  const ok = pick === null ? null : opts[pick].id === word.id
  useEffect(() => {
    if (pick === null) return
    setShowPy(true)
    saySentence(word)
  }, [pick])
  useAutoNext(ok, done, 1100)
  if (!word.ex || !word.ex.t.includes(word.h)) return <ChoiceCard word={word} fresh={false} practice={practice} onDone={onDone} />
  const { before, after } = splitAt(word.ex, word.h)
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="gap" data-word-id={word.id}>
          <Tags word={word} isNew={false} practice={practice} task="uzupełnij zdanie" />
          <div class="front-main drill-main">
            <GapSentence before={before} after={after} fill={pick === null ? undefined : opts[pick].h} state={pick === null ? undefined : ok ? 'ok' : 'bad'} showPy={showPy} />
            <p class="drill-tr">{tr(word.ex)}</p>
            <div class="drill-row">
              <PyToggle on={showPy} set={setShowPy} />
            </div>
            {ok === false && (
              <p class="muted drill-fix">
                Poprawnie:{' '}
                <span class="han" lang="zh-CN">
                  {word.h}
                </span>{' '}
                ({word.p}) — {tr(word)}
              </p>
            )}
          </div>
        </div>
      </div>
      <div class="answer-bar">
        <div class="choices two" role="group" aria-label="Które słowo pasuje?">
          {opts.map((o, k) => {
            const cls = pick === null ? '' : o.id === word.id ? 'ok' : k === pick ? 'bad' : 'used'
            return (
              <button key={o.id} class={`choice han-opt ${cls}`} lang="zh-CN" disabled={pick !== null} onClick={() => setPick(k)}>
                {o.h}
              </button>
            )
          })}
        </div>
        {ok === false && <Next onClick={() => done(false)} />}
      </div>
    </>
  )
}

/* ——— Ułóż zdanie ——— */

export function OrderCard({ word, practice = false, onDone }: { word: Word; practice?: boolean; onDone: Done }) {
  const item = useMemo(() => (word.ex ? orderItem(word.ex, Math.random) : null), [word.id])
  const [picked, setPicked] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const [showPy, setShowPy] = useState(false)
  const done = useOnce(onDone)
  if (!item) return <ChoiceCard word={word} fresh={false} practice={practice} onDone={onDone} />
  const tile = (id: number) => item.tiles.find((t) => t.id === id)!
  const toks = picked.map((id) => tile(id).tok)
  const allPlaced = picked.length === item.tiles.length
  const check = () => {
    const ok = checkOrder(item, toks)
    setChecked(ok)
    if (ok) saySentence(word)
  }
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="order" data-word-id={word.id}>
          <Tags word={word} isNew={false} practice={practice} task="ułóż zdanie" />
          <div class="drill-main">
            <p class="drill-prompt">{tr(item.ex)}</p>
            <div class={`answer-line ${checked === true ? 'ok' : checked === false ? 'bad' : ''}`} aria-label="Twoje zdanie">
              {picked.map((id) => (
                <button key={id} class="tile" disabled={checked !== null} onClick={() => setPicked(picked.filter((x) => x !== id))}>
                  {showPy && <small>{tile(id).py}</small>}
                  {tile(id).tok}
                </button>
              ))}
            </div>
            <div class="drill-row">
              <PyToggle on={showPy} set={setShowPy} />
              <span style={{ flex: 1 }} />
              {picked.length > 0 && checked === null && (
                <button class="text-btn" style={{ fontSize: '14px' }} onClick={() => setPicked([])}>
                  Wyczyść
                </button>
              )}
            </div>
            {checked === false && (
              <div class="drill-fix">
                <div class="faint" style={{ fontSize: '13px' }}>
                  Poprawnie
                </div>
                <Ruby seg={item.ex} show />
                <button class="text-btn" style={{ fontSize: '14px', padding: '6px 0' }} onClick={() => done(true)}>
                  Moja wersja też jest poprawna
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div class="answer-bar">
        {checked === null ? (
          <>
            <div class="tiles" aria-label="Wyrazy do ułożenia">
              {item.tiles.map((t) => {
                const used = picked.includes(t.id)
                return (
                  <button key={t.id} class={`tile ${used ? 'ghost' : ''}`} disabled={used} onClick={() => setPicked([...picked, t.id])}>
                    {showPy && <small>{t.py}</small>}
                    {t.tok}
                  </button>
                )
              })}
            </div>
            <button class="btn primary block" style={{ marginTop: '10px', minHeight: '56px' }} disabled={!allPlaced} onClick={check}>
              Sprawdź
            </button>
          </>
        ) : (
          <Next onClick={() => done(checked)} />
        )}
      </div>
    </>
  )
}

/* ——— Co znaczy to zdanie ——— */

export function MeaningCard({ word, practice = false, onDone }: { word: Word; practice?: boolean; onDone: Done }) {
  const opts = useMemo(() => meaningChoices(word, WORDS, Math.random), [word.id])
  const [pick, setPick] = useState<number | null>(null)
  const [showPy, setShowPy] = useState(false)
  const done = useOnce(onDone)
  const ok = pick === null ? null : opts[pick].id === word.id
  useEffect(() => saySentence(word), [word.id])
  useAutoNext(ok, done, 1000)
  if (!word.ex) return <ChoiceCard word={word} fresh={false} practice={practice} onDone={onDone} />
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="meaning" data-word-id={word.id}>
          <Tags word={word} isNew={false} practice={practice} task="co znaczy to zdanie?" />
          <div class="front-main drill-main">
            <Ruby seg={word.ex} show={showPy || pick !== null} class="drill-zh" />
            <div class="drill-row">
              <PyToggle on={showPy} set={setShowPy} />
              <SpeakBtn text={word.ex.t.join('')} label="Przeczytaj zdanie" />
            </div>
          </div>
        </div>
      </div>
      <div class="answer-bar">
        <div class="choices" role="group" aria-label="Co znaczy to zdanie?">
          {opts.map((o, k) => {
            const cls = pick === null ? '' : o.id === word.id ? 'ok' : k === pick ? 'bad' : 'used'
            return (
              <button key={o.id} class={`choice mean ${cls}`} disabled={pick !== null} onClick={() => setPick(k)}>
                {tr(o.ex!)}
              </button>
            )
          })}
        </div>
        {ok === false && <Next onClick={() => done(false)} />}
      </div>
    </>
  )
}

/* ——— Dopasuj pary ——— */

export function PairsCard({ ids, onDone }: { ids: number[]; onDone: Done }) {
  const words = useMemo(() => ids.map((id) => WORD_BY_ID.get(id)).filter((w): w is Word => !!w), [ids.join(',')])
  const left = useMemo(() => shuffle(words), [words])
  const right = useMemo(() => shuffle(words), [words])
  const [selL, setSelL] = useState<number | null>(null)
  const [selR, setSelR] = useState<number | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  const [bad, setBad] = useState<[number, number] | null>(null)
  const done = useOnce(onDone)

  useEffect(() => {
    if (selL === null || selR === null) return
    if (selL === selR) {
      setMatched((m) => [...m, selL])
      sayWord(words.find((w) => w.id === selL)!)
      setSelL(null)
      setSelR(null)
      return
    }
    setBad([selL, selR])
    const t = setTimeout(() => {
      setBad(null)
      setSelL(null)
      setSelR(null)
    }, 500)
    return () => clearTimeout(t)
  }, [selL, selR])

  // wszystkie pary dopasowane albo nie ma czego dopasować (słowa spoza listy): dalej
  const all = matched.length === words.length
  useAutoNext(all ? true : null, done, words.length ? 500 : 0)

  const cls = (id: number, side: 'l' | 'r') => {
    if (matched.includes(id)) return 'done'
    if (bad && bad[side === 'l' ? 0 : 1] === id) return 'bad'
    return (side === 'l' ? selL : selR) === id ? 'sel' : ''
  }
  return (
    <div class="flash-wrap">
      <div class="step-card slide-in" data-step="pairs" data-word-id={ids[0]}>
        <div class="face-tags">
          <span class="tag">utrwalenie</span>
          <span class="tag">dopasuj pary</span>
        </div>
        <p class="drill-tr" style={{ margin: '6px 0 12px' }}>
          Stuknij znak, a potem jego znaczenie.
        </p>
        <div class="pairs" role="group" aria-label="Dopasuj pary">
          <div class="col">
            {left.map((w) => (
              <button key={w.id} class={`choice pair h ${cls(w.id, 'l')}`} lang="zh-CN" data-id={w.id} disabled={matched.includes(w.id) || !!bad} onClick={() => setSelL(w.id)}>
                {w.h}
              </button>
            ))}
          </div>
          <div class="col">
            {right.map((w) => (
              <button key={w.id} class={`choice pair m ${cls(w.id, 'r')}`} data-id={w.id} disabled={matched.includes(w.id) || !!bad} onClick={() => setSelR(w.id)}>
                {tr(w)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

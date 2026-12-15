// Karty kroków nowego słowa (poznanie, wybór z 4, kafelki) i karta wpisywania w trybie geniusz.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { WORDS } from '../lib/data'
import { checkAnswer, choiceOptions, hasHomograph, normalizeTyped, tileSet } from '../lib/learn'
import { intervalLabel, type Rating } from '../lib/srs'
import { settings } from '../lib/store'
import { speak } from '../lib/tts'
import { Ruby, SpeakBtn, Tianzige, tr } from '../components/bits'
import { IEye, IEyeOff, IFlag } from '../components/icons'
import type { Word } from '../lib/types'

export function levelTag(w: Word) {
  return w.t === 'S' ? `HSK ${w.l} · stary` : `HSK ${w.l}`
}

export function sayWord(w: Word) {
  if (settings.value.autoSpeak) speak(w.h, settings.value.speechRate)
}

/** Pinyin zasłonięty taśmą, z przyciskiem 拼音 z boku. */
export function PinyinSlot({ text, show, onSet }: { text: string; show: boolean; onSet: (v: boolean) => void }) {
  return (
    <div class="py-slot">
      <span class="py-text" style={{ opacity: show ? 1 : 0 }} aria-hidden={!show}>
        {text}
      </span>
      <button
        class={`tape ${show ? 'off' : ''}`}
        aria-label="Odsłoń pinyin"
        onClick={(e) => {
          e.stopPropagation()
          onSet(true)
        }}
      >
        pinyin
      </button>
      <button
        class={`side-tab ${show ? 'on' : ''}`}
        aria-label={show ? 'Zasłoń pinyin' : 'Odsłoń pinyin'}
        aria-pressed={show}
        onClick={(e) => {
          e.stopPropagation()
          onSet(!show)
        }}
      >
        {show ? <IEyeOff /> : <IEye />}
        <span>拼</span>
        <span>音</span>
      </button>
    </div>
  )
}

/** Wymowa, znaczenie w obu językach i zdanie z przykładu. */
function WordDetails({ word, head = true, main = true }: { word: Word; head?: boolean; main?: boolean }) {
  const [exPy, setExPy] = useState(false)
  const meaning = tr(word)
  const other = settings.value.lang === 'en' ? word.pl : word.en
  return (
    <>
      {head && (
        <div class="back-head">
          <span class="big" lang="zh-CN">
            {word.h}
          </span>
          <span class="py-text">{word.p}</span>
          <span class="spacer" />
          <SpeakBtn text={word.h} />
        </div>
      )}
      <div class="rule" />
      {main && <div class={`meaning ${meaning.length > 70 ? 'longer' : meaning.length > 36 ? 'long' : ''}`}>{meaning}</div>}
      <div class="meaning-alt" lang={settings.value.lang === 'en' ? 'pl' : 'en'}>
        {other}
      </div>
      {word.ex && (
        <div class="example">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span class="label">例句</span>
            <span style={{ flex: 1 }} />
            <button class="text-btn" style={{ minHeight: '36px', padding: '4px 6px', fontSize: '14px' }} onClick={() => setExPy((v) => !v)}>
              {exPy ? 'Ukryj pinyin' : 'Pinyin'}
            </button>
            <SpeakBtn text={word.ex.t.join('')} label="Przeczytaj zdanie" />
          </div>
          <Ruby seg={word.ex} show={exPy} target={word.h} />
          <div class="tr">{tr(word.ex)}</div>
        </div>
      )}
    </>
  )
}

/** Znaczniki karty: poziom, „nowe” / „powtórka” / „utrwalenie” (zadanie ze słowem z wcześniej) i zadanie. */
export function Tags({ word, isNew, task, practice, onReport }: { word: Word; isNew: boolean; task?: string; practice?: boolean; onReport?: () => void }) {
  return (
    <div class="face-tags">
      <span class="tag">{levelTag(word)}</span>
      {isNew ? <span class="tag jade">nowe</span> : task && <span class="tag">{practice ? 'utrwalenie' : 'powtórka'}</span>}
      {task && <span class="tag">{task}</span>}
      <span style={{ flex: 1 }} />
      {onReport && (
        <button class="icon-btn" aria-label="Zgłoś błąd w tej karcie" onClick={onReport} style={{ width: '36px', height: '36px' }}>
          <IFlag />
        </button>
      )}
    </div>
  )
}

/** Znaczenie na górze karty: długie opisy (np. partykuły) mniejszą czcionką. */
function Prompt({ word }: { word: Word }) {
  const m = tr(word)
  return <div class={`front-meaning ${m.length > 70 ? 'longer' : m.length > 34 ? 'long' : ''}`}>{m}</div>
}

/** Puste pola na znaki słowa: ich liczba też jest podpowiedzią (店 / 商店). */
function slotSize(n: number): number {
  return n >= 4 ? 52 : n === 3 ? 60 : 64
}

/* ——— Krok 1: poznanie ——— */

export function IntroCard({ word, onNext, onReport }: { word: Word; onNext: () => void; onReport: () => void }) {
  useEffect(() => sayWord(word), [word.id])
  const n = [...word.h].length
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="intro" data-word-id={word.id}>
          <Tags word={word} isNew task="poznaj słowo" onReport={onReport} />
          <div class="intro-hz">
            <Tianzige text={word.h} size={n <= 1 ? 112 : n === 2 ? 96 : n === 3 ? 74 : 60} />
          </div>
          <div class="intro-py">
            <span class="py-text">{word.p}</span>
            <SpeakBtn text={word.h} />
          </div>
          <WordDetails word={word} head={false} />
        </div>
      </div>
      <div class="answer-bar">
        <button class="btn primary block" style={{ minHeight: '64px' }} onClick={onNext}>
          Dalej
        </button>
      </div>
    </>
  )
}

/* ——— Krok 2: wybór z 4 ——— */

/** `fresh`: krok nowego słowa (znacznik „nowe”); inaczej powtórka w lekcji. */
export function ChoiceCard({ word, fresh = true, practice = false, onDone }: { word: Word; fresh?: boolean; practice?: boolean; onDone: (ok: boolean) => void }) {
  const lang = settings.value.lang
  const opts = useMemo(() => choiceOptions(word, WORDS, lang, Math.random), [word.id])
  const [showPy, setShowPy] = useState(settings.value.pinyinOpen || hasHomograph(word, WORDS))
  const [pick, setPick] = useState<number | null>(null)
  const picked = pick === null ? null : opts[pick]
  const ok = picked?.id === word.id

  useEffect(() => {
    if (picked === null) return
    setShowPy(true)
    if (!ok) return
    sayWord(word)
    const t = setTimeout(() => onDone(true), 650)
    return () => clearTimeout(t)
  }, [pick])

  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="choice" data-word-id={word.id}>
          <Tags word={word} isNew={fresh} practice={practice} task="co to znaczy?" />
          <div class="front-main">
            <Tianzige text={word.h} size={[...word.h].length <= 1 ? 124 : [...word.h].length === 2 ? 104 : [...word.h].length === 3 ? 80 : 62} />
            <PinyinSlot text={word.p} show={showPy} onSet={setShowPy} />
          </div>
        </div>
      </div>
      <div class="answer-bar">
        <div class="choices two" role="group" aria-label="Co to znaczy?">
          {opts.map((o, k) => {
            const cls = pick === null ? '' : o.id === word.id ? 'ok' : k === pick ? 'bad' : 'used'
            return (
              <button key={o.id} class={`choice mean ${cls}`} disabled={pick !== null} onClick={() => setPick(k)}>
                {o[lang]}
              </button>
            )
          })}
        </div>
        {picked && !ok && (
          <>
            <p class="muted" style={{ margin: '10px 2px 0', fontSize: '14px' }}>
              Twoja odpowiedź to {picked.h} ({picked.p}).
            </p>
            <button class="btn primary block" style={{ marginTop: '10px' }} onClick={() => onDone(false)}>
              Dalej
            </button>
          </>
        )}
      </div>
    </>
  )
}

/* ——— Krok 3: kafelki ——— */

interface Result {
  ok: boolean
  via?: Word
  accepted?: boolean
}

function ViaNote({ res, word }: { res: Result; word: Word }) {
  if (!res.via) return null
  return (
    <p class="muted" style={{ margin: 0, fontSize: '14px', textAlign: 'center' }}>
      Też dobrze. Tu chodziło o{' '}
      <span class="han" lang="zh-CN">
        {word.h}
      </span>{' '}
      ({word.p}).
    </p>
  )
}

export function BuildCard({ word, fresh = true, onDone }: { word: Word; fresh?: boolean; onDone: (ok: boolean) => void }) {
  const lang = settings.value.lang
  const tiles = useMemo(() => tileSet(word, WORDS, Math.random), [word.id])
  const chars = [...word.h]
  const [picked, setPicked] = useState<number[]>([])
  const [res, setRes] = useState<Result | null>(null)
  const text = picked.map((id) => tiles.find((t) => t.id === id)!.ch)

  useEffect(() => {
    if (res || picked.length < chars.length) return
    const r = checkAnswer(text.join(''), word, WORDS, lang)
    setRes(r)
    if (r.ok) sayWord(word)
  }, [picked])

  const s = slotSize(chars.length)
  const state = res ? (res.ok ? 'ok' : 'bad') : ''
  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="build" data-word-id={word.id}>
          <Tags word={word} isNew={fresh} task="ułóż słowo" />
          <div class="front-main">
            <Prompt word={word} />
            <div class={`slots ${state}`} aria-label="Twoje słowo">
              {chars.map((_, i) => (
                <button
                  key={i}
                  class={`slot ${text[i] ? 'filled' : ''}`}
                  style={{ width: `${s}px`, height: `${s}px`, fontSize: `${Math.round(s * 0.6)}px` }}
                  disabled={!!res || !text[i]}
                  aria-label={text[i] ? `Usuń ${text[i]}` : `Pole ${i + 1}`}
                  onClick={() => setPicked(picked.filter((_, j) => j !== i))}
                >
                  {text[i] ?? ''}
                </button>
              ))}
            </div>
            {res && (
              <div class="step-result">
                {!res.ok && (
                  <div class="han" lang="zh-CN" style={{ fontSize: '44px', lineHeight: 1.1 }}>
                    {word.h}
                  </div>
                )}
                <div class="intro-py">
                  <span class="py-text">{word.p}</span>
                  <SpeakBtn text={word.h} />
                </div>
                <ViaNote res={res} word={word} />
              </div>
            )}
          </div>
        </div>
      </div>
      <div class="answer-bar">
        {res ? (
          <button class="btn primary block" style={{ minHeight: '64px' }} onClick={() => onDone(res.ok)}>
            Dalej
          </button>
        ) : (
          <>
            <div class="tiles han-tiles" aria-label="Znaki do ułożenia">
              {tiles.map((t) => {
                const used = picked.includes(t.id)
                return (
                  <button key={t.id} class={`tile ${used ? 'ghost' : ''}`} lang="zh-CN" disabled={used} onClick={() => setPicked([...picked, t.id])}>
                    {t.ch}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
              <button class="text-btn" onClick={() => setRes({ ok: false })}>
                Nie wiem
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}

/* ——— Tryb geniusz: wpisz znaki ——— */

const RATE3: { r: Rating; l: string }[] = [
  { r: 2, l: 'Trudne' },
  { r: 3, l: 'Dobrze' },
  { r: 4, l: 'Łatwe' },
]

export function TypeCard({
  word,
  mode,
  fresh = mode === 'new',
  intervals,
  onRate,
  onDone,
}: {
  word: Word
  mode: 'review' | 'new'
  /** Znacznik „nowe”: przy powrocie powtórki w trybie „new” (bez oceny) go nie ma. */
  fresh?: boolean
  intervals?: Record<Rating, number> | null
  onRate?: (r: Rating) => void
  onDone?: (ok: boolean, hinted: boolean) => void
}) {
  const lang = settings.value.lang
  const chars = [...word.h]
  const [val, setVal] = useState('')
  const [hint, setHint] = useState(false)
  const [res, setRes] = useState<Result | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [word.id])

  const check = () => {
    if (res || !normalizeTyped(val)) return
    const r = checkAnswer(val, word, WORDS, lang)
    setRes(r)
    input.current?.blur()
    sayWord(word)
  }

  const typed = [...normalizeTyped(val)].filter((c) => /\p{Script=Han}/u.test(c))
  const s = slotSize(chars.length)
  const passed = !!res?.ok

  return (
    <>
      <div class="flash-wrap">
        <div class="step-card slide-in" data-step="type" data-word-id={word.id}>
          <Tags word={word} isNew={fresh} task="wpisz znaki" />
          <div class="type-main">
            <Prompt word={word} />
            <div class={`slots ${passed ? 'ok' : ''}`} aria-hidden="true">
              {chars.map((c, i) => (
                <span
                  key={i}
                  class={`slot ${typed[i] || res ? 'filled' : ''}`}
                  style={{ width: `${s}px`, height: `${s}px`, fontSize: `${Math.round(s * 0.6)}px` }}
                >
                  {res ? c : (typed[i] ?? '')}
                </span>
              ))}
            </div>
            {!res && (
              <>
                <div class="type-row">
                  <input
                    ref={input}
                    class="type-in"
                    lang="zh-Hans"
                    aria-label="Wpisz znaki"
                    placeholder="汉字"
                    value={val}
                    autocomplete="off"
                    autocorrect="off"
                    autocapitalize="off"
                    spellcheck={false}
                    enterkeyhint="done"
                    onInput={(e) => setVal((e.target as HTMLInputElement).value)}
                    onKeyDown={(e) => {
                      // Enter w trakcie wybierania znaków w klawiaturze pinyin tylko zatwierdza znaki
                      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
                        e.preventDefault()
                        check()
                      }
                    }}
                  />
                  <button class="btn primary" disabled={!normalizeTyped(val)} onClick={check}>
                    Sprawdź
                  </button>
                </div>
                <div class="type-hint">
                  {hint ? (
                    <span class="py-text">{word.p}</span>
                  ) : (
                    <button class="text-btn" onClick={() => setHint(true)}>
                      Podpowiedź
                    </button>
                  )}
                  <button class="text-btn" onClick={() => setRes({ ok: false })}>
                    Nie wiem
                  </button>
                </div>
                <p class="hint" style={{ margin: 0 }}>
                  Klawiaturę chińską włączasz przyciskiem 🌐
                </p>
              </>
            )}
          </div>
          {res && (
            <div class="step-result" style={{ marginTop: '14px' }}>
              {!res.ok && normalizeTyped(val) && (
                <p class="muted" style={{ margin: 0, textAlign: 'center' }}>
                  Twoja odpowiedź:{' '}
                  <span class="han wrong-typed" lang="zh-CN">
                    {normalizeTyped(val)}
                  </span>
                </p>
              )}
              <ViaNote res={res} word={word} />
              <div class="intro-py">
                <span class="py-text">{word.p}</span>
                <SpeakBtn text={word.h} />
              </div>
              <WordDetails word={word} head={false} main={false} />
            </div>
          )}
        </div>
      </div>
      <div class="answer-bar">
        {res && !passed && (
          <>
            <button
              class="btn primary block"
              style={{ minHeight: '64px' }}
              onClick={() => (mode === 'new' ? onDone?.(false, hint) : onRate?.(1))}
            >
              Dalej
            </button>
            {normalizeTyped(val) && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '4px' }}>
                <button class="text-btn" onClick={() => setRes({ ...res, ok: true, accepted: true })}>
                  Uznaj mimo to
                </button>
              </div>
            )}
          </>
        )}
        {passed &&
          (mode === 'new' || hint ? (
            <button class="btn primary block" style={{ minHeight: '64px' }} onClick={() => (mode === 'new' ? onDone?.(true, hint) : onRate?.(2))}>
              Dalej
            </button>
          ) : (
            <div class="rate three" role="group" aria-label="Jak dobrze pamiętasz?">
              {RATE3.map(({ r, l }) => (
                <button key={r} class={`r${r}`} onClick={() => onRate?.(r)}>
                  {l}
                  <small>{intervals ? intervalLabel(intervals[r]) : ''}</small>
                </button>
              ))}
            </div>
          ))}
      </div>
    </>
  )
}

import type { ComponentChildren } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { EXAM, GRAMMAR, WORDS } from '../lib/data'
import {
  checkOrder,
  gapRound,
  matchRound,
  orderItem,
  orderItems,
  passageSet,
  pinyinItems,
  sentenceItems,
  wordPool,
  type OrderItem,
} from '../lib/exercises'
import { shuffle } from '../lib/random'
import { go } from '../lib/router'
import { cards, settings } from '../lib/store'
import { logExercise } from '../lib/actions'
import { LETTERS, Ruby, SpeakBtn, Tianzige, tr } from '../components/bits'
import { IClose } from '../components/icons'
import type { Example, Seg } from '../lib/types'
import { exPool } from './Exercises'

const N = 5

/* ——— wspólna rama ——— */

export function ExFrame({
  title,
  results,
  cur,
  onClose,
  children,
  footer,
}: {
  title: string
  results: (boolean | null)[]
  cur: number
  onClose: () => void
  children: ComponentChildren
  footer?: ComponentChildren
}) {
  return (
    <main class="screen full">
      <div class="bar">
        <button class="icon-btn" aria-label="Zamknij ćwiczenie" onClick={onClose}>
          <IClose />
        </button>
        <span class="title">{title}</span>
        <span style={{ width: '44px' }} />
      </div>
      <div class="dots" aria-label={`Zadanie ${cur + 1} z ${results.length}`}>
        {results.map((r, i) => (
          <i key={i} class={r === true ? 'ok' : r === false ? 'bad' : i === cur ? 'cur' : ''} />
        ))}
      </div>
      <div style={{ flex: 1, paddingTop: '14px' }}>{children}</div>
      {footer && <div class="answer-bar">{footer}</div>}
    </main>
  )
}

function PyToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button class="text-btn" style={{ minHeight: '36px', padding: '4px 0', fontSize: '14px' }} onClick={() => set(!on)}>
      {on ? 'Ukryj pinyin' : 'Pokaż pinyin'}
    </button>
  )
}

export function Summary({
  title,
  ok,
  n,
  onAgain,
  back = '/ex',
  children,
}: {
  title: string
  ok: number
  n: number
  onAgain: () => void
  back?: string
  children?: ComponentChildren
}) {
  const pct = n ? ok / n : 0
  return (
    <main class="screen full">
      <div class="bar">
        <button class="icon-btn" aria-label="Zamknij" onClick={() => go(back)}>
          <IClose />
        </button>
        <span class="title">{title}</span>
        <span style={{ width: '44px' }} />
      </div>
      <div class="result-big">
        <div class={`score ${pct < 0.6 ? 'low' : ''}`}>
          {ok}/{n}
        </div>
        <p class="muted">{pct === 1 ? 'Bez błędów. 太好了！' : pct >= 0.6 ? 'Dobrze. Jeszcze jedna runda?' : 'Warto powtórzyć tę część.'}</p>
      </div>
      <div style={{ flex: 1 }}>{children}</div>
      <div class="stack" style={{ marginTop: '16px' }}>
        <button class="btn primary block" onClick={onAgain}>
          Nowa runda
        </button>
        <button class="btn ghost block" onClick={() => go(back)}>
          Wróć
        </button>
      </div>
    </main>
  )
}

function useRound<T>(make: () => T): [T, () => void, number] {
  const [seed, setSeed] = useState(0)
  const round = useMemo(make, [seed])
  return [round, () => setSeed((s) => s + 1), seed]
}

function GapSentence({ before, after, fill, state, showPy }: { before: Seg; after: Seg; fill?: string; state?: 'ok' | 'bad'; showPy: boolean }) {
  return (
    <div class={`zh-line ${showPy ? 'show-py' : ''}`} lang="zh-CN" style={{ fontSize: '24px' }}>
      {before.t.map((t, i) => (
        <ruby key={`b${i}`}>
          {t}
          <rt>{before.py[i]}</rt>
        </ruby>
      ))}
      <span class={`gap ${state ? `filled-${state}` : ''}`}>{fill ?? '　'}</span>
      {after.t.map((t, i) => (
        <ruby key={`a${i}`}>
          {t}
          <rt>{after.py[i]}</rt>
        </ruby>
      ))}
    </div>
  )
}

/* ——— Czytanie 2: słowo do luki ——— */

export function ExGap() {
  const [round, again, seed] = useRound(() => gapRound(wordPool(WORDS, cards.value, exPool.value), WORDS, Math.random, N))
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<(number | null)[]>([])
  const [showPy, setShowPy] = useState(false)
  const [done, setDone] = useState(false)
  const key = seed
  const item = round.items[i]
  const pick = picks[i] ?? null
  const results = round.items.map((it, k) => (picks[k] == null ? null : round.options[picks[k]!].id === it.word.id))

  const restart = () => {
    again()
    setI(0)
    setPicks([])
    setDone(false)
  }

  if (done || !item) {
    const ok = results.filter(Boolean).length
    return (
      <Summary title="Słowo do luki" ok={ok} n={round.items.length} onAgain={restart}>
        <div class="list">
          {round.items.map((it, k) => (
            <div class="row" key={k} style={{ display: 'block' }}>
              <Ruby seg={it.word.ex!} show={false} target={it.word.h} />
              <div class="tr">{tr(it.word.ex!)}</div>
            </div>
          ))}
        </div>
      </Summary>
    )
  }

  const choose = (k: number) => {
    if (pick !== null) return
    const next = picks.slice()
    next[i] = k
    setPicks(next)
  }
  const correct = pick !== null && round.options[pick].id === item.word.id

  return (
    <ExFrame
      key={key}
      title="Słowo do luki"
      results={results}
      cur={i}
      onClose={() => go('/ex')}
      footer={
        pick !== null && (
          <button
            class="btn primary block"
            onClick={() => {
              if (i + 1 >= round.items.length) {
                logExercise('gap', results.filter(Boolean).length, round.items.length)
                setDone(true)
              } else {
                setI(i + 1)
                setShowPy(false)
              }
            }}
          >
            {i + 1 >= round.items.length ? 'Wynik' : 'Dalej'}
          </button>
        )
      }
    >
      <div class="optbank" role="group" aria-label="Słowa do wyboru">
        {round.options.map((o, k) => {
          const isAnswer = pick !== null && o.id === item.word.id
          const isWrong = pick === k && !correct
          const usedBefore = picks.some((p, idx) => idx !== i && p === k && round.options[k].id === round.items[idx].word.id)
          return (
            <button
              key={k}
              class={`choice ${isAnswer ? 'ok' : ''} ${isWrong ? 'bad' : ''} ${usedBefore ? 'used' : ''}`}
              onClick={() => choose(k)}
              disabled={pick !== null}
            >
              <span class="letter">{LETTERS[k]}</span>
              <span class="han" lang="zh-CN">
                {o.h}
              </span>
            </button>
          )
        })}
      </div>
      <div class="panel" style={{ marginTop: '16px' }}>
        <GapSentence
          before={item.before}
          after={item.after}
          fill={pick !== null ? round.options[pick].h : undefined}
          state={pick === null ? undefined : correct ? 'ok' : 'bad'}
          showPy={showPy}
        />
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <PyToggle on={showPy} set={setShowPy} />
        </div>
        {pick !== null && (
          <div class="stack" style={{ marginTop: '6px' }}>
            {!correct && (
              <div>
                Poprawnie: <b class="han" style={{ fontSize: '20px' }}>{item.word.h}</b> <span class="py">{item.word.p}</span> · {tr(item.word)}
              </div>
            )}
            <div class="tr">{tr(item.word.ex!)}</div>
          </div>
        )}
      </div>
    </ExFrame>
  )
}

/* ——— Czytanie 1: dopasowanie ——— */

export function ExMatch() {
  const [round, again] = useRound(() => matchRound(EXAM.match, Math.random, N))
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<(number | null)[]>([])
  const [showPy, setShowPy] = useState(false)
  const [done, setDone] = useState(false)
  const item = round.items[i]
  const pick = picks[i] ?? null
  const results = round.items.map((_, k) => (picks[k] == null ? null : round.options[picks[k]!].idx === k))

  const restart = () => {
    again()
    setI(0)
    setPicks([])
    setDone(false)
  }

  if (done || !item) {
    return (
      <Summary title="Dopasuj odpowiedź" ok={results.filter(Boolean).length} n={round.items.length} onAgain={restart}>
        <div class="list">
          {round.items.map((m, k) => (
            <div class="row" key={k} style={{ display: 'block' }}>
              <div class="han" style={{ fontSize: '19px' }}>
                {m.a.t.join('')}
              </div>
              <div class="han" style={{ fontSize: '19px', color: 'var(--jade)' }}>
                → {m.b.t.join('')}
              </div>
              <div class="tr">
                {tr({ pl: m.pl.a, en: m.en.a })} → {tr({ pl: m.pl.b, en: m.en.b })}
              </div>
            </div>
          ))}
        </div>
      </Summary>
    )
  }

  const correctOpt = round.options.findIndex((o) => o.idx === i)
  return (
    <ExFrame
      title="Dopasuj odpowiedź"
      results={results}
      cur={i}
      onClose={() => go('/ex')}
      footer={
        pick !== null && (
          <button
            class="btn primary block"
            onClick={() => {
              if (i + 1 >= round.items.length) {
                logExercise('match', results.filter(Boolean).length, round.items.length)
                setDone(true)
              } else {
                setI(i + 1)
                setShowPy(false)
              }
            }}
          >
            {i + 1 >= round.items.length ? 'Wynik' : 'Dalej'}
          </button>
        )
      }
    >
      <div class="panel">
        <div class="faint" style={{ fontSize: '13px', marginBottom: '4px' }}>
          Które zdanie pasuje?
        </div>
        <Ruby seg={item.a} show={showPy} class="ex-q" />
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <PyToggle on={showPy} set={setShowPy} />
          <span style={{ flex: 1 }} />
          <SpeakBtn text={item.a.t.join('')} />
        </div>
        {pick !== null && <div class="tr">{tr({ pl: item.pl.a, en: item.en.a })}</div>}
      </div>
      <div class="choices">
        {round.options.map((o, k) => {
          const usedBefore = picks.some((p, idx) => idx !== i && p === k && round.options[k].idx === idx)
          const cls = pick === null ? '' : k === correctOpt ? 'ok' : k === pick ? 'bad' : ''
          return (
            <button key={k} class={`choice ${cls} ${usedBefore ? 'used' : ''}`} disabled={pick !== null} onClick={() => setPicks(Object.assign(picks.slice(), { [i]: k }))}>
              <span class="letter">{LETTERS[k]}</span>
              <span>
                <span class="han" lang="zh-CN" style={{ fontSize: '19px' }}>
                  {o.seg.t.join('')}
                </span>
                {pick !== null && k === correctOpt && <span class="tr" style={{ display: 'block' }}>{tr(o)}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </ExFrame>
  )
}

/* ——— Czytanie 3: krótkie teksty ——— */

export function ExRead() {
  const [qs, again] = useRound(() =>
    passageSet(EXAM.passages, Math.random, N).flatMap((p) => p.qs.map((q, qi) => ({ p, q, first: qi === 0 }))),
  )
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<(number | null)[]>([])
  const [showPy, setShowPy] = useState(false)
  const [done, setDone] = useState(false)
  const item = qs[i]
  const pick = picks[i] ?? null
  const results = qs.map((x, k) => (picks[k] == null ? null : picks[k] === x.q.answer))

  const restart = () => {
    again()
    setI(0)
    setPicks([])
    setDone(false)
  }

  if (done || !item) {
    return <Summary title="Krótkie teksty" ok={results.filter(Boolean).length} n={qs.length} onAgain={restart} />
  }

  return (
    <ExFrame
      title="Krótkie teksty"
      results={results}
      cur={i}
      onClose={() => go('/ex')}
      footer={
        pick !== null && (
          <button
            class="btn primary block"
            onClick={() => {
              if (i + 1 >= qs.length) {
                logExercise('read', results.filter(Boolean).length, qs.length)
                setDone(true)
              } else {
                setI(i + 1)
              }
            }}
          >
            {i + 1 >= qs.length ? 'Wynik' : 'Dalej'}
          </button>
        )
      }
    >
      <div class="panel">
        <Ruby seg={item.p.zh} show={showPy} class="passage" />
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <PyToggle on={showPy} set={setShowPy} />
          <span style={{ flex: 1 }} />
          <SpeakBtn text={item.p.zh.t.join('')} label="Przeczytaj tekst" />
        </div>
        {pick !== null && <div class="tr">{tr(item.p)}</div>}
      </div>
      <div class="ex-q" style={{ fontSize: '20px', margin: '4px 4px 10px' }}>
        <Ruby seg={item.q.q} show={showPy} />
        {pick !== null && <div class="tr" style={{ fontFamily: 'var(--f-ui)' }}>{tr(item.q)}</div>}
      </div>
      <div class="choices">
        {item.q.opts.map((o, k) => {
          const cls = pick === null ? '' : k === item.q.answer ? 'ok' : k === pick ? 'bad' : ''
          return (
            <button key={k} class={`choice ${cls}`} disabled={pick !== null} onClick={() => setPicks(Object.assign(picks.slice(), { [i]: k }))}>
              <span class="letter">{LETTERS[k]}</span>
              <Ruby seg={o} show={showPy} class="" />
            </button>
          )
        })}
      </div>
    </ExFrame>
  )
}

/* ——— Pisanie 1: znak z pinyinu ——— */

export function ExPinyin() {
  const [items, again] = useRound(() => pinyinItems(wordPool(WORDS, cards.value, exPool.value), WORDS, Math.random, N))
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<(number | null)[]>([])
  const [done, setDone] = useState(false)
  const item = items[i]
  const pick = picks[i] ?? null
  const results = items.map((it, k) => (picks[k] == null ? null : it.options[picks[k]!].id === it.word.id))

  const restart = () => {
    again()
    setI(0)
    setPicks([])
    setDone(false)
  }

  if (done || !item) {
    return (
      <Summary title="Znak z pinyinu" ok={results.filter(Boolean).length} n={items.length} onAgain={restart}>
        <div class="list">
          {items.map((it, k) => (
            <div class="row" key={k}>
              <span class="hz han" style={{ fontSize: '26px' }}>
                {it.word.h}
              </span>
              <span class="main">
                <span class="py">{it.word.p}</span>
                <span class="t2" style={{ display: 'block' }}>
                  {tr(it.word)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </Summary>
    )
  }

  const correct = pick !== null && item.options[pick].id === item.word.id
  return (
    <ExFrame
      title="Znak z pinyinu"
      results={results}
      cur={i}
      onClose={() => go('/ex')}
      footer={
        pick !== null && (
          <button
            class="btn primary block"
            onClick={() => {
              if (i + 1 >= items.length) {
                logExercise('pinyin', results.filter(Boolean).length, items.length)
                setDone(true)
              } else setI(i + 1)
            }}
          >
            {i + 1 >= items.length ? 'Wynik' : 'Dalej'}
          </button>
        )
      }
    >
      <div class="panel">
        <div class="faint" style={{ fontSize: '13px', marginBottom: '6px' }}>
          Jaki znak pasuje do pinyinu? Na egzaminie piszesz go ręcznie, więc możesz najpierw napisać go na kartce.
        </div>
        <div class="zh-line" lang="zh-CN" style={{ fontSize: '24px', lineHeight: 2.1 }}>
          {item.before.t.join('')}
          <span class="pinyin-gap">
            <span class="p">{item.word.p}</span>
            <span class="box" style={{ color: pick === null ? undefined : correct ? 'var(--jade)' : 'var(--red)' }}>
              {pick !== null ? item.word.h : '　'}
            </span>
          </span>
          {item.after.t.join('')}
        </div>
        {pick !== null && <div class="tr">{tr(item.word.ex!)}</div>}
      </div>
      <div class="choices two">
        {item.options.map((o, k) => {
          const cls = pick === null ? '' : o.id === item.word.id ? 'ok' : k === pick ? 'bad' : ''
          return (
            <button key={k} class={`choice big ${cls}`} disabled={pick !== null} onClick={() => setPicks(Object.assign(picks.slice(), { [i]: k }))}>
              <span class="han" lang="zh-CN" style={{ fontSize: '32px' }}>
                {o.h}
              </span>
            </button>
          )
        })}
      </div>
      {pick !== null && !correct && (
        <p class="muted" style={{ marginTop: '10px' }}>
          Wybrałeś {item.options[pick].h} ({item.options[pick].p}, {tr(item.options[pick])}).
        </p>
      )}
    </ExFrame>
  )
}

/* ——— Pisanie 2: zdanie z podanym słowem ——— */

export function ExWrite() {
  const [items, again] = useRound(() => sentenceItems(wordPool(WORDS, cards.value, exPool.value), Math.random, N))
  const [i, setI] = useState(0)
  const [text, setText] = useState('')
  const [shown, setShown] = useState(false)
  const [res, setRes] = useState<(boolean | null)[]>([])
  const [showPy, setShowPy] = useState(false)
  const [done, setDone] = useState(false)
  const w = items[i]

  const restart = () => {
    again()
    setI(0)
    setRes([])
    setText('')
    setShown(false)
    setDone(false)
  }

  if (done || !w) {
    return <Summary title="Zdanie ze słowem" ok={res.filter(Boolean).length} n={items.length} onAgain={restart} />
  }

  const results = items.map((_, k) => res[k] ?? null)
  const used = text.includes(w.h)
  const self = (ok: boolean) => {
    const next = res.slice()
    next[i] = ok
    setRes(next)
    if (i + 1 >= items.length) {
      logExercise('write', next.filter(Boolean).length, items.length)
      setDone(true)
    } else {
      setI(i + 1)
      setText('')
      setShown(false)
      setShowPy(false)
    }
  }

  return (
    <ExFrame
      title="Zdanie ze słowem"
      results={results}
      cur={i}
      onClose={() => go('/ex')}
      footer={
        shown ? (
          <div class="row-gap">
            <button class="btn danger" onClick={() => self(false)}>
              Jeszcze nie umiem
            </button>
            <button class="btn primary" onClick={() => self(true)}>
              Umiem
            </button>
          </div>
        ) : (
          <button class="btn primary block" onClick={() => setShown(true)}>
            Pokaż przykład
          </button>
        )
      }
    >
      <div class="panel" style={{ textAlign: 'center' }}>
        <Tianzige text={w.h} size={w.h.length > 2 ? 64 : 84} />
        <div class="py" style={{ fontSize: '20px', marginTop: '10px' }}>
          {w.p}
        </div>
        <div class="muted">{tr(w)}</div>
      </div>
      <label class="faint" style={{ fontSize: '13px', display: 'block', margin: '0 4px 6px' }}>
        Ułóż zdanie z tym słowem: na kartce, w głowie albo na chińskiej klawiaturze.
      </label>
      <textarea class="write" lang="zh-CN" value={text} placeholder="我…" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      {text.trim() && (
        <p class="faint" style={{ fontSize: '14px', margin: '6px 4px' }}>
          {used ? '✓ Zdanie zawiera to słowo.' : 'W zdaniu nie ma jeszcze tego słowa.'}
        </p>
      )}
      {shown && w.ex && (
        <div class="panel" style={{ marginTop: '12px' }}>
          <div class="faint" style={{ fontSize: '13px' }}>
            Przykład
          </div>
          <Ruby seg={w.ex} show={showPy} target={w.h} />
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <PyToggle on={showPy} set={setShowPy} />
            <span style={{ flex: 1 }} />
            <SpeakBtn text={w.ex.t.join('')} />
          </div>
          <div class="tr">{tr(w.ex)}</div>
        </div>
      )}
    </ExFrame>
  )
}

/* ——— Ułóż zdanie ——— */

function orderSource(grammarId?: string): Example[] {
  if (grammarId) {
    const g = GRAMMAR.find((x) => x.id === grammarId)
    if (g) return [...g.quiz, ...g.examples]
  }
  const fromGrammar = GRAMMAR.flatMap((g) => g.quiz)
  const fromWords = wordPool(WORDS, cards.value, exPool.value)
    .map((w) => w.ex!)
    .filter(Boolean)
  return [...fromGrammar, ...shuffle(fromWords).slice(0, 60)]
}

export function ExOrder({ grammarId }: { grammarId?: string }) {
  const back = grammarId ? `/grammar/${grammarId}` : '/ex'
  const [items, again] = useRound<OrderItem[]>(() => {
    const src = orderSource(grammarId)
    return grammarId ? shuffle(src).slice(0, N).map((ex) => orderItem(ex, Math.random)) : orderItems(src, Math.random, N)
  })
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const [res, setRes] = useState<(boolean | null)[]>([])
  const [showPy, setShowPy] = useState(false)
  const [done, setDone] = useState(false)
  const item = items[i]

  const restart = () => {
    again()
    setI(0)
    setPicked([])
    setChecked(null)
    setRes([])
    setDone(false)
  }

  if (done || !item) {
    return <Summary title="Ułóż zdanie" ok={res.filter(Boolean).length} n={items.length} onAgain={restart} back={back} />
  }

  const results = items.map((_, k) => res[k] ?? null)
  const toks = picked.map((id) => item.tiles.find((t) => t.id === id)!.tok)
  const allPlaced = picked.length === item.tiles.length

  const check = () => {
    const ok = checkOrder(item, toks)
    setChecked(ok)
    const next = res.slice()
    next[i] = ok
    setRes(next)
  }
  const accept = () => {
    const next = res.slice()
    next[i] = true
    setRes(next)
    setChecked(true)
  }
  const nextItem = () => {
    if (i + 1 >= items.length) {
      logExercise('order', res.filter(Boolean).length, items.length)
      setDone(true)
    } else {
      setI(i + 1)
      setPicked([])
      setChecked(null)
    }
  }

  return (
    <ExFrame
      title="Ułóż zdanie"
      results={results}
      cur={i}
      onClose={() => go(back)}
      footer={
        checked === null ? (
          <button class="btn primary block" disabled={!allPlaced} onClick={check}>
            Sprawdź
          </button>
        ) : (
          <button class="btn primary block" onClick={nextItem}>
            {i + 1 >= items.length ? 'Wynik' : 'Dalej'}
          </button>
        )
      }
    >
      <p class="muted" style={{ margin: '0 4px 10px' }}>
        {tr(item.ex)}
      </p>
      <div class={`answer-line ${checked === true ? 'ok' : checked === false ? 'bad' : ''}`} aria-label="Twoje zdanie">
        {picked.map((id) => {
          const t = item.tiles.find((x) => x.id === id)!
          return (
            <button key={id} class="tile" disabled={checked !== null} onClick={() => setPicked(picked.filter((x) => x !== id))}>
              {showPy && <small>{t.py}</small>}
              {t.tok}
            </button>
          )
        })}
        {allPlaced && <span class="han" style={{ fontSize: '22px', alignSelf: 'flex-end', padding: '0 2px 8px' }}>{item.end}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', margin: '4px 0' }}>
        <PyToggle on={showPy} set={setShowPy} />
        <span style={{ flex: 1 }} />
        {picked.length > 0 && checked === null && (
          <button class="text-btn" style={{ fontSize: '14px' }} onClick={() => setPicked([])}>
            Wyczyść
          </button>
        )}
      </div>
      <div class="tiles" aria-label="Wyrazy do ułożenia">
        {item.tiles.map((t) => {
          const used = picked.includes(t.id)
          return (
            <button key={t.id} class={`tile ${used ? 'ghost' : ''}`} disabled={used || checked !== null} onClick={() => setPicked([...picked, t.id])}>
              {showPy && <small>{t.py}</small>}
              {t.tok}
            </button>
          )
        })}
      </div>
      {checked === false && (
        <div class="panel" style={{ marginTop: '14px' }}>
          <div class="faint" style={{ fontSize: '13px' }}>
            Poprawnie
          </div>
          <Ruby seg={item.ex} show={settings.value.pinyinOpen || showPy} />
          <button class="text-btn" style={{ fontSize: '14px', padding: '6px 0' }} onClick={accept}>
            Moja wersja też jest poprawna
          </button>
        </div>
      )}
    </ExFrame>
  )
}

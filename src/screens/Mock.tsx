import { useEffect, useMemo, useState } from 'preact/hooks'
import { EXAM, GRAMMAR, WORDS } from '../lib/data'
import {
  checkOrder,
  gapRound,
  matchRound,
  orderItems,
  passageSet,
  pinyinItems,
  wordPool,
  type GapRound,
  type MatchRound,
  type OrderItem,
  type PinyinItem,
} from '../lib/exercises'
import { go } from '../lib/router'
import { cards } from '../lib/store'
import { logExercise } from '../lib/actions'
import { LETTERS, Ruby, tr } from '../components/bits'
import { IClose } from '../components/icons'
import type { Passage, PassageQ } from '../lib/types'

type Q =
  | { sec: 0; kind: 'match'; round: MatchRound; idx: number }
  | { sec: 1; kind: 'gap'; round: GapRound; idx: number }
  | { sec: 2; kind: 'read'; p: Passage; q: PassageQ }
  | { sec: 3; kind: 'pinyin'; item: PinyinItem }
  | { sec: 4; kind: 'order'; item: OrderItem }

const SECTIONS = [
  { name: 'Czytanie · część 1', short: 'Dopasowanie' },
  { name: 'Czytanie · część 2', short: 'Słowo do luki' },
  { name: 'Czytanie · część 3', short: 'Teksty' },
  { name: 'Pisanie · część 1', short: 'Znak z pinyinu' },
  { name: 'Pisanie · szyk zdania', short: 'Ułóż zdanie' },
]

const MINUTES = 50

function buildTest(): Q[] {
  const rnd = Math.random
  const pool = wordPool(WORDS, cards.value, 'hsk3')
  const qs: Q[] = []
  for (let r = 0; r < 2; r++) {
    const round = matchRound(EXAM.match, rnd, 5)
    round.items.forEach((_, idx) => qs.push({ sec: 0, kind: 'match', round, idx }))
  }
  for (let r = 0; r < 2; r++) {
    const round = gapRound(pool, WORDS, rnd, 5)
    round.items.forEach((_, idx) => qs.push({ sec: 1, kind: 'gap', round, idx }))
  }
  for (const p of passageSet(EXAM.passages, rnd, 10)) for (const q of p.qs) qs.push({ sec: 2, kind: 'read', p, q })
  for (const item of pinyinItems(pool, WORDS, rnd, 5)) qs.push({ sec: 3, kind: 'pinyin', item })
  for (const item of orderItems(GRAMMAR.flatMap((g) => g.quiz), rnd, 5)) qs.push({ sec: 4, kind: 'order', item })
  return qs
}

type Ans = number | number[] | null

function isCorrect(q: Q, a: Ans): boolean {
  if (a === null || a === undefined) return false
  switch (q.kind) {
    case 'match':
      return q.round.options[a as number].idx === q.idx
    case 'gap':
      return q.round.options[a as number].id === q.round.items[q.idx].word.id
    case 'read':
      return a === q.q.answer
    case 'pinyin':
      return q.item.options[a as number].id === q.item.word.id
    case 'order':
      return checkOrder(
        q.item,
        (a as number[]).map((id) => q.item.tiles.find((t) => t.id === id)!.tok),
      )
  }
}

function fmt(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Mock() {
  const [phase, setPhase] = useState<'intro' | 'run' | 'result'>('intro')
  const [seed, setSeed] = useState(0)
  const qs = useMemo(() => (phase === 'intro' ? [] : buildTest()), [seed, phase === 'intro'])
  const [ans, setAns] = useState<Ans[]>([])
  const [i, setI] = useState(0)
  const [start, setStart] = useState(0)
  const [nowT, setNowT] = useState(Date.now())

  useEffect(() => {
    if (phase !== 'run') return
    const t = setInterval(() => setNowT(Date.now()), 1000)
    return () => clearInterval(t)
  }, [phase])

  const left = start + MINUTES * 60_000 - nowT
  const finish = () => {
    const ok = qs.filter((q, k) => isCorrect(q, ans[k] ?? null)).length
    logExercise('mock', ok, qs.length)
    setPhase('result')
  }

  useEffect(() => {
    if (phase === 'run' && left <= 0) finish()
  }, [phase, left <= 0])

  if (phase === 'intro') {
    return (
      <main class="screen full">
        <div class="bar">
          <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/ex')}>
            <IClose />
          </button>
          <span class="title">Test próbny</span>
          <span style={{ width: '44px' }} />
        </div>
        <div class="panel">
          <h2 style={{ margin: '0 0 6px' }}>Czytanie i pisanie</h2>
          <p class="muted" style={{ marginTop: 0 }}>
            Układ jak w nowym HSK 3: odpowiedzi zobaczysz dopiero na końcu.
          </p>
          <div class="list" style={{ boxShadow: 'none', background: 'var(--sheet-2)' }}>
            {[
              ['Czytanie · część 1', 'Dopasuj odpowiedź', 10],
              ['Czytanie · część 2', 'Słowo do luki', 10],
              ['Czytanie · część 3', 'Krótkie teksty', 10],
              ['Pisanie · część 1', 'Znak z pinyinu', 5],
              ['Pisanie', 'Ułóż zdanie', 5],
            ].map(([a, b, n]) => (
              <div class="row" key={String(a) + b} style={{ minHeight: '48px' }}>
                <span class="main">
                  <span class="t1" style={{ display: 'block', fontSize: '15px' }}>
                    {b}
                  </span>
                  <span class="t2">{a}</span>
                </span>
                <span class="badge">{n}</span>
              </div>
            ))}
          </div>
          <p class="faint" style={{ fontSize: '13px', marginBottom: 0 }}>
            40 zadań · {MINUTES} minut. Orientacyjny próg zaliczenia: 60%.
          </p>
        </div>
        <span style={{ flex: 1 }} />
        <button
          class="btn primary block"
          onClick={() => {
            setSeed(seed + 1)
            setAns([])
            setI(0)
            setStart(Date.now())
            setNowT(Date.now())
            setPhase('run')
          }}
        >
          Zacznij test
        </button>
      </main>
    )
  }

  if (phase === 'result') {
    const per = SECTIONS.map((s, sec) => {
      const list = qs.map((q, k) => ({ q, k })).filter((x) => x.q.sec === sec)
      return { ...s, n: list.length, ok: list.filter((x) => isCorrect(x.q, ans[x.k] ?? null)).length }
    })
    const ok = per.reduce((a, b) => a + b.ok, 0)
    const pct = Math.round((ok / qs.length) * 100)
    const wrong = qs.map((q, k) => ({ q, k })).filter((x) => !isCorrect(x.q, ans[x.k] ?? null))
    return (
      <main class="screen full">
        <div class="bar">
          <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/ex')}>
            <IClose />
          </button>
          <span class="title">Wynik testu</span>
          <span style={{ width: '44px' }} />
        </div>
        <div class="result-big">
          <div class={`score ${pct < 60 ? 'low' : ''}`}>{pct}%</div>
          <p class="muted">
            {ok} z {qs.length} poprawnie · {pct >= 60 ? 'powyżej progu 60%' : 'poniżej progu 60%'}
          </p>
        </div>
        <div class="list" style={{ marginBottom: '14px' }}>
          {per.map((s) => (
            <div class="row" key={s.name} style={{ minHeight: '50px' }}>
              <span class="main">
                <span class="t1" style={{ display: 'block', fontSize: '15px' }}>
                  {s.short}
                </span>
                <span class="t2">{s.name}</span>
              </span>
              <span class="badge">
                {s.ok}/{s.n}
              </span>
            </div>
          ))}
        </div>
        {wrong.length > 0 && (
          <>
            <div class="section-label">Do poprawy</div>
            <div class="list">
              {wrong.map(({ q, k }) => (
                <div class="row" key={k} style={{ display: 'block' }}>
                  <WrongLine q={q} />
                </div>
              ))}
            </div>
          </>
        )}
        <div class="stack" style={{ marginTop: '16px' }}>
          <button class="btn primary block" onClick={() => setPhase('intro')}>
            Nowy test
          </button>
          <button class="btn ghost block" onClick={() => go('/ex')}>
            Wróć do ćwiczeń
          </button>
        </div>
      </main>
    )
  }

  const q = qs[i]
  if (!q) return null
  const a = ans[i] ?? null
  const set = (v: Ans) => {
    const next = ans.slice()
    next[i] = v
    setAns(next)
  }
  const answered = ans.filter((x) => x !== null && x !== undefined && !(Array.isArray(x) && x.length === 0)).length

  return (
    <main class="screen full">
      <div class="bar">
        <button class="icon-btn" aria-label="Przerwij test" onClick={() => go('/ex')}>
          <IClose />
        </button>
        <span class="title">
          <span class="num">{i + 1}</span>/{qs.length} · <span class="num" style={{ color: left < 5 * 60_000 ? 'var(--red)' : undefined }}>{fmt(left)}</span>
        </span>
        <button class="text-btn" onClick={finish}>
          Zakończ
        </button>
      </div>
      <div class="progress" aria-hidden="true">
        <i style={{ width: `${(answered / qs.length) * 100}%` }} />
      </div>
      <div class="faint" style={{ fontSize: '13px', fontWeight: 600, margin: '0 4px 10px' }}>
        {SECTIONS[q.sec].name}
      </div>
      <div style={{ flex: 1 }}>
        <MockQuestion key={i} q={q} a={a} set={set} />
      </div>
      <div class="answer-bar row-gap">
        <button class="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
          Wstecz
        </button>
        {i + 1 < qs.length ? (
          <button class="btn primary" onClick={() => setI(i + 1)}>
            Dalej
          </button>
        ) : (
          <button class="btn primary" onClick={finish}>
            Zakończ test
          </button>
        )}
      </div>
    </main>
  )
}

function MockQuestion({ q, a, set }: { q: Q; a: Ans; set: (v: Ans) => void }) {
  if (q.kind === 'match') {
    const item = q.round.items[q.idx]
    return (
      <>
        <div class="panel">
          <Ruby seg={item.a} show={false} class="ex-q" />
        </div>
        <div class="choices">
          {q.round.options.map((o, k) => (
            <button key={k} class={`choice ${a === k ? 'ok' : ''}`} aria-pressed={a === k} onClick={() => set(k)}>
              <span class="letter">{LETTERS[k]}</span>
              <span class="han" lang="zh-CN" style={{ fontSize: '19px' }}>
                {o.seg.t.join('')}
              </span>
            </button>
          ))}
        </div>
      </>
    )
  }
  if (q.kind === 'gap') {
    const it = q.round.items[q.idx]
    return (
      <>
        <div class="optbank">
          {q.round.options.map((o, k) => (
            <button key={k} class={`choice ${a === k ? 'ok' : ''}`} aria-pressed={a === k} onClick={() => set(k)}>
              <span class="letter">{LETTERS[k]}</span>
              <span class="han" lang="zh-CN">
                {o.h}
              </span>
            </button>
          ))}
        </div>
        <div class="panel" style={{ marginTop: '16px' }}>
          <div class="zh-line" lang="zh-CN" style={{ fontSize: '24px' }}>
            {it.before.t.join('')}
            <span class="gap">{a !== null ? q.round.options[a as number].h : '　'}</span>
            {it.after.t.join('')}
          </div>
        </div>
      </>
    )
  }
  if (q.kind === 'read') {
    return (
      <>
        <div class="panel">
          <Ruby seg={q.p.zh} show={false} class="passage" />
        </div>
        <div class="ex-q" style={{ fontSize: '20px', margin: '4px 4px 10px' }}>
          {q.q.q.t.join('')}
        </div>
        <div class="choices">
          {q.q.opts.map((o, k) => (
            <button key={k} class={`choice ${a === k ? 'ok' : ''}`} aria-pressed={a === k} onClick={() => set(k)}>
              <span class="letter">{LETTERS[k]}</span>
              <span class="han" lang="zh-CN" style={{ fontSize: '19px' }}>
                {o.t.join('')}
              </span>
            </button>
          ))}
        </div>
      </>
    )
  }
  if (q.kind === 'pinyin') {
    const it = q.item
    return (
      <>
        <div class="panel">
          <div class="zh-line" lang="zh-CN" style={{ fontSize: '24px', lineHeight: 2.1 }}>
            {it.before.t.join('')}
            <span class="pinyin-gap">
              <span class="p">{it.word.p}</span>
              <span class="box">{a !== null ? it.options[a as number].h : '　'}</span>
            </span>
            {it.after.t.join('')}
          </div>
        </div>
        <div class="choices two">
          {it.options.map((o, k) => (
            <button key={k} class={`choice big ${a === k ? 'ok' : ''}`} aria-pressed={a === k} onClick={() => set(k)}>
              <span class="han" lang="zh-CN" style={{ fontSize: '32px' }}>
                {o.h}
              </span>
            </button>
          ))}
        </div>
      </>
    )
  }
  const it = q.item
  const picked = (a as number[] | null) ?? []
  return (
    <>
      <p class="muted" style={{ margin: '0 4px 10px' }}>
        {tr(it.ex)}
      </p>
      <div class="answer-line">
        {picked.map((id) => (
          <button key={id} class="tile" onClick={() => set(picked.filter((x) => x !== id))}>
            {it.tiles.find((t) => t.id === id)!.tok}
          </button>
        ))}
      </div>
      <div class="tiles" style={{ marginTop: '12px' }}>
        {it.tiles.map((t) => (
          <button key={t.id} class={`tile ${picked.includes(t.id) ? 'ghost' : ''}`} disabled={picked.includes(t.id)} onClick={() => set([...picked, t.id])}>
            {t.tok}
          </button>
        ))}
      </div>
    </>
  )
}

function WrongLine({ q }: { q: Q }) {
  switch (q.kind) {
    case 'match': {
      const m = q.round.items[q.idx]
      return (
        <>
          <div class="han" style={{ fontSize: '18px' }}>
            {m.a.t.join('')} → <span style={{ color: 'var(--jade)' }}>{m.b.t.join('')}</span>
          </div>
          <div class="tr">{tr({ pl: m.pl.a, en: m.en.a })}</div>
        </>
      )
    }
    case 'gap': {
      const w = q.round.items[q.idx].word
      return (
        <>
          <Ruby seg={w.ex!} show={false} target={w.h} />
          <div class="tr">{tr(w.ex!)}</div>
        </>
      )
    }
    case 'read':
      return (
        <>
          <div class="han" style={{ fontSize: '17px' }}>
            {q.q.q.t.join('')} <span style={{ color: 'var(--jade)' }}>{q.q.opts[q.q.answer].t.join('')}</span>
          </div>
          <div class="tr">{tr(q.q)}</div>
        </>
      )
    case 'pinyin':
      return (
        <div>
          <span class="han" style={{ fontSize: '22px', color: 'var(--jade)' }}>
            {q.item.word.h}
          </span>{' '}
          <span class="py">{q.item.word.p}</span> · {tr(q.item.word)}
        </div>
      )
    case 'order':
      return (
        <>
          <div class="han" style={{ fontSize: '19px', color: 'var(--jade)' }}>
            {q.item.ex.t.join('')}
          </div>
          <div class="tr">{tr(q.item.ex)}</div>
        </>
      )
  }
}

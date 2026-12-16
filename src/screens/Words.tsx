import { useMemo, useState } from 'preact/hooks'
import { WORDS } from '../lib/data'
import { toneless } from '../lib/exercises'
import { intervalLabel, isMastered } from '../lib/srs'
import { cards, triage } from '../lib/store'
import { currentLesson, learnNow, lessonLeftToday, resetWord } from '../lib/actions'
import { Ruby, Sheet, SpeakBtn, Tianzige, toast, tr } from '../components/bits'
import { ISearch } from '../components/icons'
import type { CardRec, Word } from '../lib/types'

type Filter = 'all' | 'l1' | 'l2' | 'l3' | 'new' | 'learning' | 'mastered' | 'hard'

const FILTERS: { v: Filter; l: string }[] = [
  { v: 'all', l: 'Wszystkie' },
  { v: 'l3', l: 'HSK 3' },
  { v: 'l2', l: 'HSK 2' },
  { v: 'l1', l: 'HSK 1' },
  { v: 'new', l: 'Do poznania' },
  { v: 'learning', l: 'W nauce' },
  { v: 'mastered', l: 'Utrwalone' },
  { v: 'hard', l: 'Trudne' },
]

function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
}

function status(c: CardRec | undefined): 'new' | 'learning' | 'mastered' | 'hard' {
  if (!c) return 'new'
  if (c.lapses >= 2 && !isMastered(c)) return 'hard'
  return isMastered(c) ? 'mastered' : 'learning'
}

const STATUS_LABEL = { new: 'do poznania', learning: 'w nauce', mastered: 'utrwalone', hard: 'trudne' }

export function Words() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(120)
  const [open, setOpen] = useState<Word | null>(null)
  const cs = cards.value

  const list = useMemo(() => {
    const query = q.trim()
    const fq = fold(query)
    const tq = toneless(query)
    return WORDS.filter((w) => {
      const st = status(cs[String(w.id)])
      if (filter === 'l1' && w.l !== 1) return false
      if (filter === 'l2' && w.l !== 2) return false
      if (filter === 'l3' && w.l !== 3) return false
      if ((filter === 'new' || filter === 'learning' || filter === 'mastered' || filter === 'hard') && st !== filter) return false
      if (!query) return true
      if (w.h.includes(query)) return true
      if (tq && toneless(w.p).startsWith(tq)) return true
      return fold(w.pl).includes(fq) || fold(w.en).includes(fq)
    })
  }, [q, filter, cs])

  return (
    <main class="screen">
      <div class="sticky">
        <div class="head" style={{ marginBottom: '10px' }}>
          <h1>
            <span class="han">词语</span>Słowa
          </h1>
          <span class="spacer" />
          <span class="faint num">{list.length}</span>
        </div>
        <div class="search">
          <ISearch />
          <input
            type="search"
            value={q}
            placeholder="Znak, pinyin albo tłumaczenie"
            aria-label="Szukaj słowa"
            onInput={(e) => {
              setQ((e.target as HTMLInputElement).value)
              setLimit(120)
            }}
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck={false}
          />
        </div>
        <div class="chips" role="group" aria-label="Filtr">
          {FILTERS.map((f) => (
            <button
              key={f.v}
              class="chip"
              aria-pressed={filter === f.v}
              onClick={() => {
                setFilter(f.v)
                setLimit(120)
              }}
            >
              {f.l}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div class="empty">
          <span class="han">无</span>
          Nic nie pasuje. Spróbuj pinyinu bez tonów, np. „xuexi”.
        </div>
      ) : (
        <div class="list" style={{ marginTop: '8px' }}>
          {list.slice(0, limit).map((w) => {
            const st = status(cs[String(w.id)])
            return (
              <button class="row word-row" key={w.id} onClick={() => setOpen(w)}>
                <span class="hz" lang="zh-CN">
                  {w.h}
                </span>
                <span class="main">
                  <span class="py" style={{ display: 'block', fontSize: '15px' }}>
                    {w.p}
                  </span>
                  <span class="t2" style={{ display: 'block' }}>
                    {tr(w)}
                  </span>
                </span>
                <span class="badge">{w.l}</span>
                <span class={`state-dot ${st}`} aria-label={STATUS_LABEL[st]} />
              </button>
            )
          })}
        </div>
      )}
      {list.length > limit && (
        <button class="btn ghost block" style={{ marginTop: '12px' }} onClick={() => setLimit(limit + 200)}>
          Pokaż więcej ({list.length - limit})
        </button>
      )}

      {open && <WordSheet w={open} onClose={() => setOpen(null)} />}
    </main>
  )
}

function WordSheet({ w, onClose }: { w: Word; onClose: () => void }) {
  const [showPy, setShowPy] = useState(true)
  const c = cards.value[String(w.id)]
  const st = status(c)
  const due = c ? c.due - Date.now() : 0
  return (
    <Sheet onClose={onClose} label={`Słowo ${w.h}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <span class="tag">HSK {w.l}</span>
        <span class={`tag ${st === 'mastered' ? 'jade' : st === 'hard' ? 'red' : ''}`}>{STATUS_LABEL[st]}</span>
        {triage.value[w.id] === 'u' && !c && <span class="tag red">do nauki</span>}
        <span style={{ flex: 1 }} />
        <SpeakBtn text={w.h} />
      </div>
      <Tianzige text={w.h} size={w.h.length > 2 ? 72 : 96} />
      <div style={{ textAlign: 'center', margin: '12px 0 4px' }}>
        <div class="py" style={{ fontSize: '22px' }}>
          {w.p}
        </div>
        <div style={{ fontSize: '20px', fontWeight: 600 }}>{w.pl}</div>
        <div class="faint">{w.en}</div>
      </div>
      {w.ex && (
        <div class="example">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span class="label">例句</span>
            <span style={{ flex: 1 }} />
            <button class="text-btn" style={{ minHeight: '36px', fontSize: '14px' }} onClick={() => setShowPy(!showPy)}>
              {showPy ? 'Ukryj pinyin' : 'Pinyin'}
            </button>
            <SpeakBtn text={w.ex.t.join('')} label="Przeczytaj zdanie" />
          </div>
          <Ruby seg={w.ex} show={showPy} target={w.h} />
          <div class="tr">{tr(w.ex)}</div>
        </div>
      )}
      <p class="faint" style={{ fontSize: '14px', textAlign: 'center' }}>
        {c
          ? due <= 0
            ? 'Do powtórki teraz.'
            : `Następna powtórka za ${intervalLabel(due)}. Powtórzone ${c.reps}×, zapomniane ${c.lapses}×.`
          : 'Jeszcze nie w nauce.'}
      </p>
      <div class="row-gap">
        {c ? (
          <button
            class="btn danger"
            onClick={() => {
              resetWord(w.id)
              toast('Postęp słowa wyzerowany')
              onClose()
            }}
          >
            Zacznij od nowa
          </button>
        ) : (
          <button
            class="btn primary"
            onClick={() => {
              learnNow(w.id)
              toast(
                lessonLeftToday.value > 0 && !currentLesson.value
                  ? 'Słowo będzie pierwsze w dzisiejszej lekcji'
                  : 'Słowo będzie pierwsze w następnej lekcji',
              )
              onClose()
            }}
          >
            Ucz się teraz
          </button>
        )}
      </div>
    </Sheet>
  )
}

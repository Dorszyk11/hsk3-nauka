import { useEffect, useRef, useState } from 'preact/hooks'
import { go } from '../lib/router'
import { settings } from '../lib/store'
import { triageLeft, triageMark, undoTriage, type Undo } from '../lib/actions'
import { PenMark, SpeakBtn, Tianzige, tr } from '../components/bits'
import { IClose, IEye, IEyeOff, IUndo } from '../components/icons'
import type { Word } from '../lib/types'

export function Triage() {
  const [list] = useState<Word[]>(() => triageLeft.value)
  const [idx, setIdx] = useState(0)
  const [showPy, setShowPy] = useState(settings.value.pinyinOpen)
  const [showMeaning, setShowMeaning] = useState(false)
  const [mark, setMark] = useState<'ok' | 'bad' | null>(null)
  const [undos, setUndos] = useState<Undo[]>([])
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)
  const busy = useRef(false)
  const word = list[idx]
  const counts = useRef({ k: 0, u: 0 })

  const decide = (known: boolean) => {
    if (!word || busy.current) return
    busy.current = true
    const u = triageMark(word.id, known)
    counts.current[known ? 'k' : 'u']++
    setUndos((x) => [...x.slice(-19), u])
    setMark(known ? 'ok' : 'bad')
    setTimeout(() => {
      setMark(null)
      setDx(0)
      setShowMeaning(false)
      setShowPy(settings.value.pinyinOpen)
      setIdx((i) => i + 1)
      busy.current = false
    }, 300)
  }

  const undo = () => {
    const u = undos[undos.length - 1]
    if (!u || busy.current) return
    undoTriage(u)
    setUndos(undos.slice(0, -1))
    setIdx((i) => Math.max(0, i - 1))
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') decide(true)
      else if (e.key === 'ArrowLeft') decide(false)
      else if (e.key === ' ') {
        e.preventDefault()
        setShowMeaning(true)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  if (!word) {
    return (
      <main class="screen full">
        <div class="bar">
          <button class="icon-btn" aria-label="Zamknij" onClick={() => go('/today')}>
            <IClose />
          </button>
          <span class="title">Przegląd HSK 1–2</span>
          <span style={{ width: '44px' }} />
        </div>
        <div class="empty" style={{ flex: 1 }}>
          <span class="han">复习</span>
          <h2 style={{ margin: '0 0 8px' }}>{list.length ? 'Przegląd skończony' : 'Wszystko przejrzane'}</h2>
          {list.length > 0 && (
            <p>
              Znasz: {counts.current.k}. Do nauki: {counts.current.u}. Zapomniane słowa dostaniesz w pierwszej kolejności, przed nowymi z
              HSK 3.
            </p>
          )}
        </div>
        <button class="btn primary block" onClick={() => go('/today')}>
          Wróć do „Dziś”
        </button>
      </main>
    )
  }

  const rot = Math.max(-12, Math.min(12, dx / 14))

  return (
    <main class="screen full">
      <div class="study-top">
        <button class="icon-btn" aria-label="Zakończ przegląd" onClick={() => go('/today')}>
          <IClose />
        </button>
        <span class="count">
          {idx + 1} / {list.length}
        </span>
        <button class="icon-btn" aria-label="Cofnij" disabled={!undos.length} onClick={undo} style={{ opacity: undos.length ? 1 : 0.3 }}>
          <IUndo />
        </button>
      </div>
      <div class="progress" aria-hidden="true">
        <i style={{ width: `${(idx / list.length) * 100}%` }} />
      </div>
      <p class="faint" style={{ textAlign: 'center', margin: '0 0 10px', fontSize: '14px' }}>
        Przesuń w prawo: znam · w lewo: nie znam
      </p>

      <div class="flash-wrap">
        <div
          key={word.id}
          class="flash slide-in"
          style={{ transform: dx ? `translateX(${dx}px) rotate(${rot}deg)` : undefined, transition: dx ? 'none' : undefined, touchAction: 'pan-y' }}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return
            start.current = e.clientX
          }}
          onPointerMove={(e) => {
            if (start.current !== null) setDx(e.clientX - start.current)
          }}
          onPointerUp={() => {
            const d = dx
            start.current = null
            if (d > 90) decide(true)
            else if (d < -90) decide(false)
            else setDx(0)
          }}
          onPointerCancel={() => {
            start.current = null
            setDx(0)
          }}
        >
          <section class="face front">
            <div class="face-tags">
              <span class="tag">HSK {word.l}</span>
              {dx > 40 && <span class="tag jade">znam</span>}
              {dx < -40 && <span class="tag red">nie znam</span>}
              <span style={{ flex: 1 }} />
              <SpeakBtn text={word.h} />
            </div>
            <div class="front-main">
              <Tianzige text={word.h} size={word.h.length > 2 ? 84 : undefined} />
              <div class="py-slot">
                <span class="py-text" style={{ opacity: showPy ? 1 : 0 }}>
                  {word.p}
                </span>
                <button class={`tape ${showPy ? 'off' : ''}`} aria-label="Odsłoń pinyin" onClick={() => setShowPy(true)}>
                  pinyin
                </button>
                <button
                  class={`side-tab ${showPy ? 'on' : ''}`}
                  aria-label={showPy ? 'Zasłoń pinyin' : 'Odsłoń pinyin'}
                  aria-pressed={showPy}
                  onClick={() => setShowPy((v) => !v)}
                >
                  {showPy ? <IEyeOff /> : <IEye />}
                  <span>拼</span>
                  <span>音</span>
                </button>
              </div>
              {showMeaning ? (
                <div class="front-meaning" style={{ fontSize: '22px' }}>
                  {tr(word)}
                </div>
              ) : (
                <button class="text-btn" onClick={() => setShowMeaning(true)}>
                  Sprawdź znaczenie
                </button>
              )}
            </div>
          </section>
          {mark && <PenMark kind={mark} />}
        </div>
      </div>

      <div class="answer-bar row-gap">
        <button class="btn danger" style={{ minHeight: '64px' }} onClick={() => decide(false)}>
          Nie znam
        </button>
        <button class="btn primary" style={{ minHeight: '64px' }} onClick={() => decide(true)}>
          Znam
        </button>
      </div>
    </main>
  )
}

import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { signal } from '@preact/signals'
import type { Seg } from '../lib/types'
import { settings } from '../lib/store'
import { speak } from '../lib/tts'
import { ISpeak } from './icons'

/** 田字格: każdy znak w osobnej kratce z przerywanym krzyżem. */
export function Tianzige({ text, size }: { text: string; size?: number }) {
  const chars = [...text].filter((c) => c.trim() && c !== ' ')
  const s = size ?? (chars.length <= 1 ? 148 : chars.length === 2 ? 122 : chars.length === 3 ? 94 : 74)
  return (
    <div class="tzg" aria-label={text}>
      {chars.map((c, i) => (
        <div class="tzg-cell" key={i} style={{ width: `${s}px`, height: `${s}px` }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <line x1="50" y1="0" x2="50" y2="100" />
            <line x1="0" y1="50" x2="100" y2="50" />
          </svg>
          <span class="ch" style={{ fontSize: `${Math.round(s * 0.74)}px` }}>
            {c}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Zdanie z pinyinem nad słowami (ruby). */
export function Ruby({
  seg,
  show,
  target,
  class: cls,
}: {
  seg: Seg
  show: boolean
  target?: string
  class?: string
}) {
  return (
    <div class={`zh-line ${show ? 'show-py' : ''} ${cls ?? ''}`} lang="zh-CN">
      {seg.t.map((tok, i) =>
        seg.py[i] ? (
          <ruby key={i} class={target && tok === target ? 'target' : undefined}>
            {tok}
            <rt>{seg.py[i]}</rt>
          </ruby>
        ) : (
          <span key={i}>{tok}</span>
        ),
      )}
    </div>
  )
}

export function SpeakBtn({ text, label = 'Wymowa' }: { text: string; label?: string }) {
  return (
    <button
      class="icon-btn"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        speak(text, settings.value.speechRate)
      }}
    >
      <ISpeak />
    </button>
  )
}

/** Ślad czerwonego długopisu nauczyciela: kółko z ptaszkiem albo krzyżyk. */
export function PenMark({ kind }: { kind: 'ok' | 'half' | 'bad' }) {
  return (
    <svg class="pen" viewBox="0 0 100 100" aria-hidden="true">
      {kind === 'bad' ? (
        <>
          <path d="M24 22 C40 40, 58 60, 78 80" />
          <path d="M78 20 C60 40, 42 60, 22 80" />
        </>
      ) : kind === 'half' ? (
        <>
          <path d="M20 54 L40 74 L60 46" />
          <path d="M56 70 L76 52" />
        </>
      ) : (
        <>
          <path d="M50 8 C24 8, 8 28, 10 52 C12 78, 34 92, 56 90 C80 88, 94 68, 90 44 C87 24, 70 10, 46 12" />
          <path d="M30 52 L45 67 L72 34" />
        </>
      )}
    </svg>
  )
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ComponentChildren; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div class="sheet-back" onClick={onClose}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div class="grab" />
        {children}
      </div>
    </div>
  )
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />
}

export function Seg2<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { v: T; l: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} aria-pressed={o.v === value} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  )
}

export const toastMsg = signal<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(msg: string): void {
  toastMsg.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastMsg.value = null), 2600)
}
export function Toast() {
  return toastMsg.value ? (
    <div class="toast" role="status">
      {toastMsg.value}
    </div>
  ) : null
}

export function tr(o: { pl: string; en: string }): string {
  return settings.value.lang === 'en' ? o.en : o.pl
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G']

/** Zdanie z luką na słowo (pinyin nad wyrazami do odsłonięcia). */
export function GapSentence({ before, after, fill, state, showPy }: { before: Seg; after: Seg; fill?: string; state?: 'ok' | 'bad'; showPy: boolean }) {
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

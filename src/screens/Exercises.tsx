import { signal } from '@preact/signals'
import { go } from '../lib/router'
import { exlog } from '../lib/store'
import { Seg2 } from '../components/bits'
import { IChev } from '../components/icons'
import type { Pool } from '../lib/exercises'

const saved = typeof localStorage !== 'undefined' ? (localStorage.getItem('exPool') as Pool | null) : null
export const exPool = signal<Pool>(saved ?? 'seen')

function last(kind: string): string | null {
  for (let i = exlog.value.length - 1; i >= 0; i--) {
    const e = exlog.value[i]
    if (e.kind === kind) return `ostatnio ${e.ok}/${e.n}`
  }
  return null
}

function Item({ path, kind, glyph, title, sub }: { path: string; kind: string; glyph: string; title: string; sub: string }) {
  const l = last(kind)
  return (
    <button class="row" onClick={() => go(path)}>
      <span class="glyph" aria-hidden="true">
        {glyph}
      </span>
      <span class="main">
        <span class="t1" style={{ display: 'block' }}>
          {title}
        </span>
        <span class="t2" style={{ display: 'block' }}>
          {sub}
        </span>
      </span>
      {l && <span class="badge">{l}</span>}
      <IChev class="chev" />
    </button>
  )
}

export function Exercises() {
  return (
    <main class="screen">
      <div class="head">
        <h1>
          <span class="han">练习</span>Ćwiczenia
        </h1>
      </div>
      <p class="muted" style={{ margin: '-6px 4px 14px' }}>
        Zadania ułożone jak w nowym egzaminie HSK 3: części czytania i pisania.
      </p>
      <Seg2
        label="Z jakich słów układać zadania"
        value={exPool.value}
        options={[
          { v: 'seen', l: 'Poznane' },
          { v: 'hsk3', l: 'Całe HSK 3' },
          { v: 'all', l: 'HSK 1–3' },
        ]}
        onChange={(v) => {
          exPool.value = v
          localStorage.setItem('exPool', v)
        }}
      />

      <div class="section-label">
        <span class="han">阅读</span>Czytanie
      </div>
      <div class="list">
        <Item path="/ex/match" kind="match" glyph="一" title="Dopasuj odpowiedź" sub="Część 1: które zdanie pasuje do którego" />
        <Item path="/ex/gap" kind="gap" glyph="二" title="Słowo do luki" sub="Część 2: wybierz słowo z ramki" />
        <Item path="/ex/read" kind="read" glyph="三" title="Krótkie teksty" sub="Część 3: przeczytaj i odpowiedz" />
      </div>

      <div class="section-label">
        <span class="han">书写</span>Pisanie
      </div>
      <div class="list">
        <Item path="/ex/pinyin" kind="pinyin" glyph="一" title="Znak z pinyinu" sub="Część 1: który znak pasuje do pinyinu" />
        <Item path="/ex/write" kind="write" glyph="二" title="Zdanie z podanym słowem" sub="Część 2: ułóż zdanie, porównaj z przykładem" />
        <Item path="/ex/order" kind="order" glyph="序" title="Ułóż zdanie" sub="Szyk wyrazów: trening do części 2" />
      </div>

      <div class="section-label">
        <span class="han">模拟</span>Test próbny
      </div>
      <button class="panel row" style={{ width: '100%' }} onClick={() => go('/mock')}>
        <span class="glyph" aria-hidden="true">
          考
        </span>
        <span class="main">
          <span class="t1" style={{ display: 'block' }}>
            Czytanie i pisanie, 40 zadań
          </span>
          <span class="t2" style={{ display: 'block', whiteSpace: 'normal' }}>
            50 minut, jak na egzaminie. Wynik w procentach i lista błędów.
          </span>
        </span>
        {last('mock') && <span class="badge">{last('mock')}</span>}
        <IChev class="chev" />
      </button>
      <p class="faint" style={{ fontSize: '13px', margin: '4px 4px 0' }}>
        Słuchanie (30 z 70 zadań na egzaminie) nie jest tu ćwiczone. Przy każdym słowie i zdaniu możesz za to odsłuchać wymowę przyciskiem z głośnikiem.
      </p>
    </main>
  )
}

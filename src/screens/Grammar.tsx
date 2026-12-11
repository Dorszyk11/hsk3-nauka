import { useState } from 'preact/hooks'
import { GRAMMAR, RADICALS } from '../lib/data'
import { go } from '../lib/router'
import { settings } from '../lib/store'
import { Ruby, Seg2, SpeakBtn, Tianzige, tr } from '../components/bits'
import { IBack, IChev } from '../components/icons'

export function Grammar() {
  const [tab, setTab] = useState<'g' | 'r'>(() => (sessionStorage.getItem('grammarTab') as 'g' | 'r') || 'g')
  const lang = settings.value.lang
  return (
    <main class="screen">
      <div class="head">
        <h1>
          <span class="han">语法</span>Gramatyka
        </h1>
      </div>
      <Seg2
        label="Sekcja"
        value={tab}
        options={[
          { v: 'g', l: `Konstrukcje (${GRAMMAR.length})` },
          { v: 'r', l: `Klucze znaków (${RADICALS.length})` },
        ]}
        onChange={(v) => {
          setTab(v)
          sessionStorage.setItem('grammarTab', v)
        }}
      />
      <div style={{ height: '14px' }} />
      {tab === 'g' ? (
        <div class="list">
          {GRAMMAR.map((g) => (
            <button class="row" key={g.id} onClick={() => go(`/grammar/${g.id}`)}>
              <span class="main">
                <span class="t1" style={{ display: 'block' }}>
                  {g[lang].title}
                </span>
                <span class="t2 han" style={{ display: 'block', fontSize: '16px', color: 'var(--jade-ink)' }}>
                  {g.pattern}
                </span>
              </span>
              <IChev class="chev" />
            </button>
          ))}
        </div>
      ) : (
        <>
          <p class="muted" style={{ margin: '0 4px 12px', fontSize: '15px' }}>
            Klucze i części znaków podpowiadają znaczenie albo wymowę. Pomagają rozpoznać nowe znaki.
          </p>
          <div class="radical-grid">
            {RADICALS.map((r) => (
              <div class="radical" key={r.c}>
                <div class="top">
                  <Tianzige text={r.c} size={54} />
                  <div>
                    <div class="han" style={{ fontSize: '16px' }}>
                      {r.name}
                    </div>
                    <div class="faint" style={{ fontSize: '12px' }}>
                      {tr(r.pos)}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{tr(r.meaning)}</div>
                <div style={{ fontSize: '14px', marginTop: '6px' }}>
                  {r.examples.map((e) => (
                    <div key={e.h}>
                      <span class="han" style={{ fontSize: '18px' }}>
                        {e.h}
                      </span>{' '}
                      <span class="py" style={{ fontSize: '13px' }}>
                        {e.p}
                      </span>{' '}
                      <span class="faint">{tr(e)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  )
}

export function GrammarDetail({ id }: { id: string }) {
  const g = GRAMMAR.find((x) => x.id === id)
  const [showPy, setShowPy] = useState(false)
  if (!g) {
    go('/grammar', true)
    return null
  }
  const lang = settings.value.lang
  return (
    <main class="screen full">
      <div class="bar">
        <button class="icon-btn" aria-label="Wróć do listy" onClick={() => go('/grammar')}>
          <IBack />
        </button>
        <span class="title han" style={{ fontSize: '18px' }}>
          {g.zh}
        </span>
        <span style={{ width: '44px' }} />
      </div>
      <h2 style={{ margin: '0 4px 12px', fontFamily: 'var(--f-round)', fontSize: '24px' }}>{g[lang].title}</h2>
      <div class="pattern" lang="zh-CN">
        {g.pattern}
      </div>
      <p style={{ margin: '14px 4px', fontSize: '17px', lineHeight: 1.55 }}>{g[lang].explain}</p>
      <div style={{ display: 'flex', alignItems: 'center', margin: '0 4px' }}>
        <span class="section-label" style={{ margin: '8px 0' }}>
          Przykłady
        </span>
        <span style={{ flex: 1 }} />
        <button class="text-btn" style={{ fontSize: '14px' }} onClick={() => setShowPy(!showPy)}>
          {showPy ? 'Ukryj pinyin' : 'Pokaż pinyin'}
        </button>
      </div>
      <div class="list" style={{ marginBottom: '16px' }}>
        {g.examples.map((ex, k) => (
          <div class="row" key={k} style={{ alignItems: 'flex-start' }}>
            <span class="main">
              <Ruby seg={ex} show={showPy} />
              <div class="tr">{tr(ex)}</div>
            </span>
            <SpeakBtn text={ex.t.join('')} />
          </div>
        ))}
      </div>
      <span style={{ flex: 1 }} />
      <button class="btn primary block" onClick={() => go(`/ex/order/${g.id}`)}>
        Ćwicz: ułóż zdania
      </button>
    </main>
  )
}

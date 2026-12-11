import { addDays, dayKey, parseDay, plural } from '../lib/core'
import { WORD_BY_ID } from '../lib/data'
import { parseKey } from '../lib/session'
import { isMastered } from '../lib/srs'
import { accuracy, forecast, hardest, history, perDayCounts, studiedDays } from '../lib/stats'
import { cards, exlog, logs } from '../lib/store'
import { now, today } from '../lib/actions'
import { streakDays } from '../lib/core'
import { Columns, Lines } from '../components/Charts'
import { tr } from '../components/bits'

const EX_NAMES: Record<string, string> = {
  match: 'Dopasowanie',
  gap: 'Słowo do luki',
  read: 'Teksty',
  pinyin: 'Znak z pinyinu',
  write: 'Zdanie ze słowem',
  order: 'Ułóż zdanie',
  mock: 'Test próbny',
}

function short(key: string): string {
  return parseDay(key).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })
}

export function Progress() {
  const t = today.value
  const ls = logs.value
  const cs = cards.value
  const studied = studiedDays(ls)
  const streak = streakDays(studied, t)
  const since30 = parseDay(addDays(t, -29)).getTime()
  const acc = accuracy(ls, since30)
  const recKeys = Object.keys(cs).filter((k) => !k.endsWith('p'))
  const known = recKeys.length
  const mastered = recKeys.filter((k) => isMastered(cs[k])).length

  if (ls.length === 0) {
    return (
      <main class="screen">
        <div class="head">
          <h1>
            <span class="han">进步</span>Postępy
          </h1>
        </div>
        <div class="empty">
          <span class="han">始</span>
          Wykresy pojawią się po pierwszej nauce albo po szybkim przeglądzie HSK 1–2.
        </div>
      </main>
    )
  }

  const days30 = perDayCounts(ls, t, 30)
  const fc = forecast(cs, now.value, 14)
  const hist = history(ls, t, 60)
  const weeks = 17
  const startDay = (() => {
    // heatmapa od poniedziałku
    const d = parseDay(t)
    const dow = (d.getDay() + 6) % 7
    return addDays(t, -(weeks - 1) * 7 - dow)
  })()
  const perDayAll = new Map<string, number>()
  for (const l of ls) {
    const k = dayKey(l.t)
    perDayAll.set(k, (perDayAll.get(k) ?? 0) + 1)
  }
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const day = addDays(startDay, i)
    const n = perDayAll.get(day) ?? 0
    const lvl = n === 0 ? '' : n < 20 ? 'l1' : n < 60 ? 'l2' : 'l3'
    return { day, n, lvl, out: day > t }
  })
  const since = parseDay(addDays(t, -29)).getTime()
  const exAgg = new Map<string, { ok: number; n: number }>()
  for (const e of exlog.value) {
    if (e.t < since) continue
    const a = exAgg.get(e.kind) ?? { ok: 0, n: 0 }
    a.ok += e.ok
    a.n += e.n
    exAgg.set(e.kind, a)
  }
  const hard = hardest(cs, 8)

  return (
    <main class="screen">
      <div class="head">
        <h1>
          <span class="han">进步</span>Postępy
        </h1>
      </div>

      <div class="tiles4">
        <div class="stat">
          <div class="n">{streak}</div>
          <div class="l">{plural(streak, 'dzień', 'dni', 'dni')} z rzędu</div>
        </div>
        <div class="stat">
          <div class="n">{acc.n ? `${Math.round((acc.ok / acc.n) * 100)}%` : '—'}</div>
          <div class="l">pamiętane w powtórkach (30 dni)</div>
        </div>
        <div class="stat">
          <div class="n">{known}</div>
          <div class="l">słów w nauce</div>
        </div>
        <div class="stat">
          <div class="n">{mastered}</div>
          <div class="l">utrwalonych (odstęp 21+ dni)</div>
        </div>
      </div>

      <section class="panel">
        <div class="chart-title">Karty dziennie</div>
        <div class="chart-sub">Ostatnie 30 dni: powtórki i nowe słowa razem. Stuknij słupek.</div>
        <Columns
          label="Liczba kart dziennie w ostatnich 30 dniach"
          data={days30.map((d) => ({ key: d.day, label: short(d.day), value: d.reviews + d.fresh }))}
          unit={(n) => `${n} ${plural(n, 'karta', 'karty', 'kart')}`}
        />
      </section>

      <section class="panel">
        <div class="chart-title">Prognoza powtórek</div>
        <div class="chart-sub">Ile kart wróci w najbliższych 14 dniach (dziś z zaległymi).</div>
        <Columns
          label="Prognoza powtórek na 14 dni"
          data={fc.map((v, i) => {
            const day = addDays(t, i)
            return { key: day, label: i === 0 ? 'dziś' : short(day), value: v }
          })}
          unit={(n) => `${n} ${plural(n, 'powtórka', 'powtórki', 'powtórek')}`}
        />
      </section>

      <section class="panel">
        <div class="chart-title">Słowa w czasie</div>
        <div class="chart-sub">Ostatnie 60 dni: słowa w nauce i utrwalone.</div>
        <Lines
          label="Liczba słów w nauce i utrwalonych w ostatnich 60 dniach"
          labels={hist.map((h) => short(h.day))}
          series={[
            { name: 'W nauce', color: 'var(--s2)', values: hist.map((h) => h.known) },
            { name: 'Utrwalone', color: 'var(--s1)', values: hist.map((h) => h.mastered) },
          ]}
        />
      </section>

      <section class="panel">
        <div class="chart-title">Kalendarz nauki</div>
        <div class="chart-sub">Ostatnie {weeks} tygodni. Ciemniejszy kwadrat = więcej kart.</div>
        <div class="heat" role="img" aria-label={`Kalendarz nauki: ${studied.size} dni z nauką`}>
          {cells.map((c) => (
            <i key={c.day} class={`${c.lvl} ${c.out ? 'out' : ''}`} title={`${short(c.day)}: ${c.n}`} />
          ))}
        </div>
        <div class="legend" style={{ marginTop: '10px' }}>
          <span>
            <i style={{ background: 'var(--grid-soft)' }} />
            1–19
          </span>
          <span>
            <i style={{ background: 'var(--grid)' }} />
            20–59
          </span>
          <span>
            <i style={{ background: 'var(--jade)' }} />
            60+
          </span>
        </div>
      </section>

      {exAgg.size > 0 && (
        <section class="panel">
          <div class="chart-title">Ćwiczenia egzaminacyjne</div>
          <div class="chart-sub">Odsetek dobrych odpowiedzi, ostatnie 30 dni.</div>
          {[...exAgg.entries()].map(([k, a]) => (
            <div class="hbar" key={k}>
              <span>{EX_NAMES[k] ?? k}</span>
              <div class="track">
                <div class="fill" style={{ width: `${(a.ok / a.n) * 100}%` }} />
              </div>
              <span class="v">{Math.round((a.ok / a.n) * 100)}%</span>
            </div>
          ))}
        </section>
      )}

      {hard.length > 0 && (
        <>
          <div class="section-label">Najczęściej zapominane</div>
          <div class="list">
            {hard.map((h) => {
              const w = WORD_BY_ID.get(parseKey(h.key).wordId)
              if (!w) return null
              return (
                <div class="row word-row" key={h.key}>
                  <span class="hz">{w.h}</span>
                  <span class="main">
                    <span class="py" style={{ display: 'block', fontSize: '15px' }}>
                      {w.p}
                    </span>
                    <span class="t2">{tr(w)}</span>
                  </span>
                  <span class="badge">{h.lapses}×</span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </main>
  )
}

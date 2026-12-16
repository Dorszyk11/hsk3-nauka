import { useState } from 'preact/hooks'
import { addDays, daysOf, lessonMinutes, parseDay, plural, practiceCount } from '../lib/core'
import { WORDS } from '../lib/data'
import { daysToExam } from '../lib/plan'
import { go } from '../lib/router'
import { levelProgress } from '../lib/stats'
import { cards, settings } from '../lib/store'
import {
  currentLesson,
  dueToday,
  hasNextLesson,
  lessonLeftToday,
  lessonsDoneToday,
  nextLessonPlan,
  nextTopic,
  now,
  queueNew,
  rescuable,
  streak,
  studied,
  today,
  triageLeft,
} from '../lib/actions'
import { GoalBar } from '../components/goal'
import { isStandalone } from '../lib/push'
import { IChev, IClose, IGear, IPlay } from '../components/icons'
import { account, cloudEnabled, cloudReady } from '../lib/cloud'

const WEEKDAYS = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb']

function longDate(key: string): string {
  return parseDay(key).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function Today() {
  const t = today.value
  const s = settings.value
  const days = daysToExam(s, t)
  const due = dueToday.value
  const tri = triageLeft.value.length
  const lv = levelProgress(WORDS, cards.value)
  const [hideInstall, setHideInstall] = useState(() => localStorage.getItem('hideInstall') === '1')
  const showInstall = !isStandalone() && !hideInstall
  const [hideCloud, setHideCloud] = useState(() => localStorage.getItem('hideCloud') === '1')
  const showCloud = cloudEnabled && cloudReady.value && !account.value && !hideCloud && !showInstall
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6))
  void now.value
  const done = lessonsDoneToday.value > 0
  const left = lessonLeftToday.value
  const cur = currentLesson.value
  const pct = cur ? Math.round((cur.units / Math.max(1, cur.goal)) * 100) : 0
  const next = nextLessonPlan.value
  const lost = rescuable.value

  // gdy wczoraj nie było lekcji, seria z przyciskiem ratowania idzie na samą górę
  const streakPanel = (
    <section class="panel" aria-label="Seria">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        <span class="num" style={{ fontSize: '28px', fontWeight: 700 }}>
          {streak.value}
        </span>
        <span class="muted">{plural(streak.value, 'dzień', 'dni', 'dni')} nauki z rzędu</span>
      </div>
      <div class="week">
        {week.map((d) => {
          const on = studied.value.has(d)
          const miss = lost > 0 && d === addDays(t, -1)
          return (
            <div class="d" key={d}>
              <span class={`dot ${on ? 'on' : ''} ${d === t ? 'today' : ''} ${miss ? 'miss' : ''}`}>{on ? '学' : miss ? '!' : ''}</span>
              {WEEKDAYS[parseDay(d).getDay()]}
            </div>
          )
        })}
      </div>
      {lost > 0 && (
        <div class="rescue">
          <p>
            {cur?.rescue
              ? `Wczorajsza lekcja w toku: ${pct}% zrobione. Dokończ ją, a uratujesz serię ${daysOf(lost)}.`
              : cur
                ? `Wczoraj nie było lekcji. Dokończ rozpoczętą, potem zrób wczorajszą, a uratujesz serię ${daysOf(lost)}.`
                : `Wczoraj nie było lekcji. Zrób ją dzisiaj, a uratujesz serię ${daysOf(lost)}.`}
          </p>
          {(!cur || cur.rescue) && (
            <button class="btn primary block" onClick={() => go('/study/rescue')}>
              {cur ? 'Dokończ wczorajszą lekcję' : 'Zrób wczorajszą lekcję'}
            </button>
          )}
        </div>
      )}
    </section>
  )

  return (
    <main class="screen">
      <div class="head">
        <h1>
          <span class="han">今天</span>Dziś
        </h1>
        <span class="spacer" />
        <button class="icon-btn" aria-label="Ustawienia" onClick={() => go('/settings')}>
          <IGear />
        </button>
      </div>
      <p class="today-date">{longDate(t)}</p>

      {showInstall && (
        <div class="banner">
          <div>
            <b>Zainstaluj na iPhonie</b>
            W Safari stuknij Udostępnij → „Do ekranu początkowego”. Ucz się potem z ikony, bo postęp z Safari nie przechodzi do apki.
          </div>
          <button
            class="icon-btn x"
            aria-label="Zamknij podpowiedź"
            onClick={() => {
              localStorage.setItem('hideInstall', '1')
              setHideInstall(true)
            }}
          >
            <IClose />
          </button>
        </div>
      )}

      {showCloud && (
        <div class="banner">
          <div>
            <b>Zapisuj postęp w chmurze</b>
            Zaloguj się raz, a postęp nie zniknie przy zmianie telefonu.
            <button class="text-btn" style={{ padding: '6px 0 0', minHeight: 0, display: 'block' }} onClick={() => go('/account')}>
              Zaloguj się albo załóż konto
            </button>
          </div>
          <button
            class="icon-btn x"
            aria-label="Zamknij podpowiedź"
            onClick={() => {
              localStorage.setItem('hideCloud', '1')
              setHideCloud(true)
            }}
          >
            <IClose />
          </button>
        </div>
      )}

      {lost > 0 && streakPanel}

      <section class="panel" aria-label="Plan na dziś">
        {days !== null ? (
          <button class="row" style={{ padding: 0, minHeight: 0, marginBottom: '16px' }} onClick={() => go('/settings')}>
            <div class="countdown main">
              <span class="big">{Math.max(0, days)}</span>
              <span class="unit">
                {days <= 0 ? 'Egzamin już dziś!' : `${plural(days, 'dzień', 'dni', 'dni')} do egzaminu`}
                <span class="muted" style={{ display: 'block', fontWeight: 400, fontSize: '14px' }}>
                  {parseDay(s.examDate!).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </span>
            </div>
          </button>
        ) : (
          <button class="btn ghost block" style={{ marginBottom: '16px' }} onClick={() => go('/settings')}>
            Ustaw datę egzaminu
          </button>
        )}
        <div class="goal-head">
          <h2>Cel na dziś</h2>
          {(done || left > 0) && <span class="val">{done ? 'Zrobiony ✓' : '1 lekcja'}</span>}
        </div>
        {(done || left > 0) && <GoalBar fill={done ? 1 : cur && !cur.rescue ? pct / 100 : 0} />}
        <p class="goal-sub">
          {cur ? (
            cur.rescue ? (
              done ? 'Dzisiejsza lekcja zrobiona, wczorajsza w toku.' : 'Dzisiejsza lekcja czeka, aż dokończysz wczorajszą.'
            ) : (
              `${done ? 'Dodatkowa lekcja' : 'Lekcja'} w toku: ${pct}% zrobione. Dokończ, a wrócisz do tej samej karty.`
            )
          ) : left > 0 ? (
            `${next.fresh ? nextTopic.value : 'Dzień powtórek'} · ${lessonParts(next.fresh, next.reviews)}, ok. ${lessonMinutes(next.fresh, next.reviews, practiceCount(next.fresh))} min.`
          ) : done ? (
            <span class="goal-done">Cel na dziś zrobiony. Dzisiejsze słowa wrócą jutro.</span>
          ) : (
            'Na dziś nie ma nic do nauki.'
          )}
        </p>
        {cur?.rescue && lost > 0 ? null : cur || left > 0 ? (
          <button class="btn primary block" onClick={() => go('/study')}>
            <IPlay /> {!cur ? 'Ucz się' : cur.rescue ? 'Dokończ wczorajszą lekcję' : done ? 'Dokończ dodatkową lekcję' : 'Dokończ lekcję'}
          </button>
        ) : (
          hasNextLesson.value && (
            <button class="btn ghost block" onClick={() => go('/study/extra')}>
              Dodatkowa lekcja · {next.fresh ? nextTopic.value || 'nowe słowa' : 'powtórki'}
            </button>
          )
        )}
        <p class="faint pace" style={{ fontSize: '13px', margin: '10px 0 0', textAlign: 'center' }}>
          {`Jedna lekcja dziennie · zostało ${queueNew.value.length} ${plural(queueNew.value.length, 'słowo', 'słowa', 'słów')} do poznania`}
          {due > 0 && ` · ${due} ${plural(due, 'powtórka', 'powtórki', 'powtórek')} w kolejce`}
        </p>
      </section>

      {tri > 0 && (
        <button class="panel row" style={{ width: '100%', borderRadius: '22px' }} onClick={() => go('/triage')}>
          <span class="glyph" aria-hidden="true">
            复
          </span>
          <span class="main">
            <span class="t1" style={{ display: 'block' }}>
              Szybki przegląd HSK 1–2
            </span>
            <span class="t2" style={{ display: 'block', whiteSpace: 'normal' }}>
              Zaznacz, co pamiętasz, a zapomniane słowa trafią do nauki. Zostało {tri}.
            </span>
          </span>
          <IChev class="chev" />
        </button>
      )}

      {lost === 0 && streakPanel}

      <section class="panel" aria-label="Poziomy">
        <div class="lvl-total">
          <span>Cała lista</span>
          <span class="val">
            {lv.reduce((a, l) => a + l.known, 0)}/{lv.reduce((a, l) => a + l.total, 0)} słów
          </span>
        </div>
        <p class="faint" style={{ fontSize: '13px', margin: '0 0 12px' }}>
          1000 słów z listy nauczycielki (HSK 3.0, poziomy 1–3) i 13 ze starego HSK 1–2.
        </p>
        {lv.map((l) => (
          <div class="lvl" key={l.level}>
            <span class="name">HSK {l.level}</span>
            <div class="meter" role="img" aria-label={`HSK ${l.level}: utrwalone ${l.mastered}, w nauce ${l.known - l.mastered}, razem ${l.total}`}>
              <i class="m" style={{ width: `${(l.mastered / l.total) * 100}%` }} />
              <i class="k" style={{ width: `${((l.known - l.mastered) / l.total) * 100}%` }} />
            </div>
            <span class="val">
              {l.known}/{l.total}
            </span>
          </div>
        ))}
        <div class="legend">
          <span>
            <i style={{ background: 'var(--jade)' }} />
            utrwalone
          </span>
          <span>
            <i style={{ background: 'var(--grid)' }} />w nauce
          </span>
        </div>
      </section>
    </main>
  )
}

/** „5 nowych słów i 8 powtórek” (bez części zerowych). */
function lessonParts(fresh: number, reviews: number): string {
  const parts: string[] = []
  if (fresh > 0) parts.push(`${fresh} ${plural(fresh, 'nowe słowo', 'nowe słowa', 'nowych słów')}`)
  if (reviews > 0) parts.push(`${reviews} ${plural(reviews, 'powtórka', 'powtórki', 'powtórek')}`)
  return parts.join(' i ')
}

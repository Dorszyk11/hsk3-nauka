import { LESSON_NEW, plural } from '../lib/core'
import { MIN_LESSON } from '../lib/plan'
import { useEffect, useRef, useState } from 'preact/hooks'
import { go } from '../lib/router'
import { persist, reports, resetAll, settings } from '../lib/store'
import { lessonsPerDayPlan, perDayNew, queueNew, syncPlan } from '../lib/actions'
import { exportBackup, importBackup } from '../lib/backup'
import { currentSubscription, isStandalone, pushSupported, subscribe, subscriptionCode, unsubscribe } from '../lib/push'
import { canSpeak, speak } from '../lib/tts'
import { Seg2, Sheet, Switch, toast } from '../components/bits'
import { IBack, IChev, IShare } from '../components/icons'
import { account, cloudEnabled, lastSync, syncState, wipeRemote } from '../lib/cloud'
import type { Settings as S } from '../lib/types'

function update(patch: Partial<S>): void {
  settings.value = { ...settings.value, ...patch }
  void persist('settings')
  syncPlan()
}

export function syncLabel(): string {
  const st = syncState.value
  if (st === 'syncing') return 'Synchronizuję…'
  if (st === 'offline') return 'Brak internetu: zmiany wyślę, gdy wróci połączenie'
  if (st === 'error') return 'Ostatnia synchronizacja nie wyszła. Spróbuję ponownie.'
  if (!lastSync.value) return 'Postęp zapisuje się w chmurze'
  const d = new Date(lastSync.value)
  const same = d.toDateString() === new Date().toDateString()
  const when = same ? d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })
  return `Zapisane w chmurze · ${when}`
}

export function Settings() {
  const s = settings.value
  const [confirmReset, setConfirmReset] = useState(false)
  const [code, setCode] = useState<string | null>(null)
  const [pushBusy, setPushBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const standalone = isStandalone()

  useEffect(() => {
    void currentSubscription().then((sub) => setCode(sub ? subscriptionCode(sub) : null))
  }, [])

  return (
    <main class="screen">
      <div class="bar">
        <button class="icon-btn" aria-label="Wróć" onClick={() => go('/today')}>
          <IBack />
        </button>
        <span class="title">Ustawienia</span>
        <span style={{ width: '44px' }} />
      </div>

      {cloudEnabled && (
        <>
          <div class="section-label">Konto</div>
          <div class="list">
            <button class="row" onClick={() => go('/account')}>
              <span class="main">
                <span class="t1" style={{ display: 'block' }}>
                  {account.value ? account.value.email : 'Zaloguj się'}
                </span>
                <span class="t2" style={{ display: 'block', whiteSpace: 'normal' }}>
                  {account.value ? syncLabel() : 'Postęp zapisze się w chmurze i nie zniknie przy zmianie telefonu'}
                </span>
              </span>
              <IChev class="chev" />
            </button>
          </div>
        </>
      )}

      <div class="section-label">Nauka</div>
      <div class="list">
        <div class="setting">
          <div class="main">
            Tłumaczenia
            <div class="sub">Na odwrocie fiszek, w zdaniach i w gramatyce</div>
          </div>
          <div style={{ width: '150px' }}>
            <Seg2
              label="Język tłumaczeń"
              value={s.lang}
              options={[
                { v: 'pl', l: 'Polski' },
                { v: 'en', l: 'English' },
              ]}
              onChange={(v) => update({ lang: v })}
            />
          </div>
        </div>
        <div class="setting">
          <label class="main" for="exam">
            Data egzaminu
            <div class="sub">Apka rozłoży nowe słowa tak, żeby zdążyć</div>
          </label>
          <input id="exam" type="date" value={s.examDate ?? ''} onChange={(e) => update({ examDate: (e.target as HTMLInputElement).value || null })} />
        </div>
        <div class="setting">
          <div class="main">
            Nowe słowa dziennie
            <div class="sub">
              {s.newMode === 'auto' && s.examDate ? `Teraz ${perDayNew.value}/dzień · ` : ''}
              {lessonsPerDay(lessonsPerDayPlan.value)} · zostało {queueNew.value.length} do poznania
            </div>
          </div>
          {s.newMode === 'auto' && s.examDate ? (
            <button class="text-btn" onClick={() => update({ newMode: 'manual', newPerDay: perDayNew.value })}>
              Ustaw ręcznie
            </button>
          ) : (
            <div class="stepper">
              <button aria-label="Mniej" onClick={() => update({ newMode: 'manual', newPerDay: Math.max(0, s.newPerDay - 5) })}>
                −
              </button>
              <span class="num">{s.newPerDay}</span>
              <button aria-label="Więcej" onClick={() => update({ newMode: 'manual', newPerDay: Math.min(100, s.newPerDay + 5) })}>
                +
              </button>
            </div>
          )}
        </div>
        {s.newMode === 'manual' && s.examDate && (
          <div class="setting">
            <div class="main">
              <div class="sub" style={{ fontSize: '14px' }}>
                Wróć do tempa liczonego z daty egzaminu
              </div>
            </div>
            <button class="text-btn" onClick={() => update({ newMode: 'auto' })}>
              Automatycznie
            </button>
          </div>
        )}
        <div class="setting">
          <div class="main">
            Pinyin od razu widoczny
            <div class="sub">Wyłączone: pinyin zasłonięty, odsłaniasz przyciskiem 拼音</div>
          </div>
          <Switch label="Pinyin od razu widoczny" on={s.pinyinOpen} onChange={(v) => update({ pinyinOpen: v })} />
        </div>
        <div class="setting">
          <div class="main">
            Fiszki w drugą stronę
            <div class="sub">
              {s.genius ? 'W trybie geniusz każda fiszka jest już w tę stronę' : 'Także znaczenie → 汉字, gdy słowo przejdzie do powtórek'}
            </div>
          </div>
          <Switch label="Fiszki w drugą stronę" on={s.production && !s.genius} disabled={s.genius} onChange={(v) => update({ production: v })} />
        </div>
        <div class="setting">
          <div class="main">
            Tryb geniusz
            <div class="sub">Każdą fiszkę odpowiadasz, wpisując znaki chińską klawiaturą</div>
          </div>
          <Switch label="Tryb geniusz" on={s.genius} onChange={(v) => update({ genius: v })} />
        </div>
        {s.genius && (
          <div class="setting" style={{ display: 'block' }}>
            <p class="muted" style={{ margin: 0, fontSize: '14px' }}>
              Nie masz chińskiej klawiatury? W iPhonie: Ustawienia → Ogólne → Klawiatura → Klawiatury → Dodaj nową klawiaturę → Chiński
              uproszczony → Pinyin – QWERTY. Podczas nauki przełączasz ją przyciskiem 🌐.
            </p>
          </div>
        )}
      </div>

      <div class="section-label">Wymowa</div>
      <div class="list">
        <div class="setting">
          <div class="main">
            Czytaj słowo po odwróceniu karty
            <div class="sub">{canSpeak() ? 'Głos chiński wbudowany w iOS' : 'Ta przeglądarka nie ma syntezy mowy'}</div>
          </div>
          <Switch label="Czytaj słowo po odwróceniu" on={s.autoSpeak} onChange={(v) => update({ autoSpeak: v })} />
        </div>
        <div class="setting">
          <label class="main" for="rate">
            Tempo mowy
          </label>
          <input
            id="rate"
            type="range"
            min="0.5"
            max="1.1"
            step="0.1"
            value={s.speechRate}
            onChange={(e) => {
              const v = Number((e.target as HTMLInputElement).value)
              update({ speechRate: v })
              speak('你好，我们一起学习汉语。', v)
            }}
          />
        </div>
      </div>

      <div class="section-label">Wygląd</div>
      <div class="list">
        <div class="setting">
          <div class="main">Motyw</div>
          <div style={{ width: '210px' }}>
            <Seg2
              label="Motyw"
              value={s.theme}
              options={[
                { v: 'auto', l: 'Auto' },
                { v: 'light', l: 'Jasny' },
                { v: 'dark', l: 'Ciemny' },
              ]}
              onChange={(v) => update({ theme: v })}
            />
          </div>
        </div>
      </div>

      <div class="section-label">Przypomnienia</div>
      <div class="list">
        <div class="setting" style={{ display: 'block' }}>
          {!pushSupported() || !standalone ? (
            <p style={{ margin: 0 }} class="muted">
              Powiadomienia działają w apce dodanej do ekranu początkowego (iOS 16.4 lub nowszy). Otwórz HSK 3 z ikony i wróć tutaj.
            </p>
          ) : code ? (
            <>
              <p style={{ margin: '0 0 8px' }}>
                <b>Przypomnienia włączone na tym telefonie.</b> Codziennie około 19:00 dostaniesz powiadomienie z liczbą powtórek na dziś.
              </p>
              <p class="muted" style={{ margin: '0 0 8px', fontSize: '14px' }}>
                Jeśli jeszcze tego nie zrobiłeś, skopiuj kod i wklej go Claude'owi w rozmowie. Bez tego serwer nie wie, dokąd wysłać przypomnienie.
              </p>
              <div class="code">{code}</div>
              <div class="row-gap" style={{ marginTop: '10px' }}>
                <button
                  class="btn"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(code)
                      toast('Kod skopiowany')
                    } catch {
                      toast('Zaznacz kod i skopiuj go ręcznie')
                    }
                  }}
                >
                  Kopiuj kod
                </button>
                <button
                  class="btn ghost"
                  onClick={async () => {
                    await unsubscribe()
                    setCode(null)
                    toast('Przypomnienia wyłączone')
                  }}
                >
                  Wyłącz
                </button>
              </div>
            </>
          ) : (
            <>
              <p style={{ margin: '0 0 10px' }} class="muted">
                Codzienne powiadomienie około 19:00: ile masz powtórek i nowych słów. Na ikonie pojawi się licznik.
              </p>
              <button
                class="btn primary block"
                disabled={pushBusy}
                onClick={async () => {
                  setPushBusy(true)
                  try {
                    const sub = await subscribe()
                    setCode(subscriptionCode(sub))
                    toast('Przypomnienia włączone')
                  } catch (e) {
                    toast((e as Error).message)
                  } finally {
                    setPushBusy(false)
                  }
                }}
              >
                Włącz przypomnienia
              </button>
            </>
          )}
        </div>
      </div>

      <div class="section-label">Kopia zapasowa</div>
      <div class="list">
        <div class="setting" style={{ display: 'block' }}>
          <p class="muted" style={{ margin: '0 0 10px', fontSize: '14px' }}>
            Postęp jest zapisany tylko na tym telefonie. Raz na jakiś czas zapisz kopię w Plikach albo w iCloud. Kopia zawiera też zgłoszone błędy (
            {reports.value.length}).
          </p>
          <div class="row-gap">
            <button
              class="btn"
              onClick={async () => {
                try {
                  const r = await exportBackup()
                  toast(r === 'shared' ? 'Kopia gotowa' : 'Kopia pobrana')
                } catch {
                  /* anulowane */
                }
              }}
            >
              <IShare /> Zapisz kopię
            </button>
            <button class="btn ghost" onClick={() => fileRef.current?.click()}>
              Wczytaj
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const f = (e.target as HTMLInputElement).files?.[0]
              if (!f) return
              try {
                await importBackup(f)
                syncPlan()
                toast('Postęp wczytany z kopii')
              } catch (err) {
                toast((err as Error).message)
              }
              ;(e.target as HTMLInputElement).value = ''
            }}
          />
        </div>
      </div>

      <div class="section-label">Inne</div>
      <div class="list">
        <button class="row" onClick={() => setConfirmReset(true)}>
          <span class="main" style={{ color: 'var(--red)', fontWeight: 600 }}>
            Wyzeruj cały postęp
          </span>
        </button>
      </div>

      <div class="section-label">Źródła</div>
      <p class="faint" style={{ fontSize: '13px', margin: '0 4px', lineHeight: 1.6 }}>
        Lista słów i pinyin: HSK 3.0, nowy sylabus (chinesetest.cn), w opracowaniu „HSK 3.0 Vocabulary and Character Components” (Eve). Angielskie
        znaczenia: CC-CEDICT (CC BY-SA 4.0). Słowa ze starego HSK 1–2: complete-hsk-vocabulary (MIT). Pismo: LXGW WenKai (SIL OFL 1.1). Polskie
        tłumaczenia, zdania i gramatyka przygotowane z pomocą Claude: jeśli coś się nie zgadza, zgłoś to flagą na karcie.
      </p>

      {confirmReset && (
        <Sheet onClose={() => setConfirmReset(false)} label="Wyzeruj postęp">
          <h2 style={{ margin: '4px 0 6px' }}>Wyzerować cały postęp?</h2>
          <p class="muted">
            Znikną powtórki, historia i wyniki ćwiczeń z tego telefonu{account.value ? ' i z chmury' : ''}. Ustawienia zostaną. Tego nie da się cofnąć bez kopii
            zapasowej.
          </p>
          <div class="row-gap">
            <button class="btn ghost" onClick={() => setConfirmReset(false)}>
              Anuluj
            </button>
            <button
              class="btn danger"
              onClick={async () => {
                try {
                  await wipeRemote()
                } catch {
                  toast('Nie udało się wyczyścić chmury. Sprawdź internet i spróbuj jeszcze raz.')
                  return
                }
                await resetAll()
                await persist('settings')
                syncPlan()
                setConfirmReset(false)
                toast('Postęp wyzerowany')
              }}
            >
              Wyzeruj
            </button>
          </div>
        </Sheet>
      )}
    </main>
  )
}

/** „3 lekcje dziennie (po 3–5 słów)” przy 10 nowych słowach dziennie (tematy dzielone po równo). */
function lessonsPerDay(n: number): string {
  return n === 0 ? 'bez nowych słów' : `${n} ${plural(n, 'lekcja', 'lekcje', 'lekcji')} dziennie (po ${MIN_LESSON}–${LESSON_NEW} słów)`
}

import { useState } from 'preact/hooks'
import { go } from '../lib/router'
import { account, errorText, sendReset, setNewPassword, signIn, signOut, signUp, sync, syncState } from '../lib/cloud'
import { Seg2, toast } from '../components/bits'
import { IBack } from '../components/icons'
import { syncLabel } from './Settings'

function Bar({ title, back = '/settings' }: { title: string; back?: string }) {
  return (
    <div class="bar">
      <button class="icon-btn" aria-label="Wróć" onClick={() => go(back)}>
        <IBack />
      </button>
      <span class="title">{title}</span>
      <span style={{ width: '44px' }} />
    </div>
  )
}

export function Account() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  if (account.value) {
    return (
      <main class="screen full">
        <Bar title="Konto" />
        <div class="panel">
          <div class="faint" style={{ fontSize: '13px' }}>
            Zalogowano jako
          </div>
          <div style={{ fontSize: '19px', fontWeight: 650, margin: '2px 0 10px', wordBreak: 'break-all' }}>{account.value.email}</div>
          <p class="muted" style={{ margin: 0 }}>
            {syncLabel()}
          </p>
        </div>
        <p class="muted" style={{ margin: '0 4px 16px', fontSize: '15px' }}>
          Postęp zapisuje się najpierw na telefonie, a do chmury trafia w tle, gdy jest internet. Na innym urządzeniu zaloguj się tym samym kontem: postęp
          pojawi się sam. Nie trzeba się logować ponownie.
        </p>
        <div class="stack">
          <button class="btn primary block" disabled={syncState.value === 'syncing'} onClick={() => void sync().then(() => toast('Zsynchronizowane'))}>
            Synchronizuj teraz
          </button>
          <button
            class="btn ghost block"
            onClick={async () => {
              await signOut()
              toast('Wylogowano. Postęp został na tym telefonie.')
            }}
          >
            Wyloguj się
          </button>
        </div>
      </main>
    )
  }

  const submit = async (e: Event) => {
    e.preventDefault()
    setErr(null)
    setInfo(null)
    if (!email.includes('@')) return setErr('Wpisz adres e-mail.')
    if (pass.length < 8) return setErr('Hasło musi mieć co najmniej 8 znaków.')
    setBusy(true)
    try {
      if (mode === 'in') {
        await signIn(email, pass)
        toast('Zalogowano. Postęp zapisuje się w chmurze.')
        go('/today')
      } else {
        const ready = await signUp(email, pass)
        if (ready) {
          toast('Konto założone. Postęp zapisuje się w chmurze.')
          go('/today')
        } else {
          setInfo('Sprawdź pocztę i potwierdź adres linkiem z maila. Potem wróć tutaj i zaloguj się.')
          setMode('in')
        }
      }
    } catch (x) {
      setErr(errorText(x))
    } finally {
      setBusy(false)
    }
  }

  const forgot = async () => {
    setErr(null)
    setInfo(null)
    if (!email.includes('@')) return setErr('Wpisz najpierw swój adres e-mail.')
    setBusy(true)
    try {
      await sendReset(email)
      setInfo('Wysłałem maila z linkiem do zmiany hasła. Otwórz go na tym urządzeniu, ustaw nowe hasło, a potem zaloguj się w apce.')
    } catch (x) {
      setErr(errorText(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main class="screen full">
      <Bar title="Konto" />
      <p class="muted" style={{ margin: '0 4px 16px', fontSize: '15px' }}>
        Zaloguj się raz, a apka zapamięta Cię na tym urządzeniu. Postęp zapisze się w chmurze, więc nie zniknie przy zmianie telefonu i będzie też na
        komputerze.
      </p>
      <Seg2
        label="Logowanie albo nowe konto"
        value={mode}
        options={[
          { v: 'in', l: 'Mam konto' },
          { v: 'up', l: 'Nowe konto' },
        ]}
        onChange={(v) => {
          setMode(v)
          setErr(null)
        }}
      />
      <form class="panel auth" style={{ marginTop: '14px' }} onSubmit={submit}>
        <label for="email">E-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellcheck={false}
          value={email}
          onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
          required
        />
        <label for="password">Hasło</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          minLength={8}
          value={pass}
          onInput={(e) => setPass((e.target as HTMLInputElement).value)}
          required
        />
        {mode === 'up' && <p class="faint hint-small">iPhone zaproponuje mocne hasło i zapamięta je w pęku kluczy. Potem wystarczy Face ID.</p>}
        {err && (
          <p class="form-err" role="alert">
            {err}
          </p>
        )}
        {info && (
          <p class="form-info" role="status">
            {info}
          </p>
        )}
        <button class="btn primary block" type="submit" disabled={busy}>
          {busy ? 'Chwila…' : mode === 'in' ? 'Zaloguj się' : 'Załóż konto'}
        </button>
        {mode === 'in' && (
          <button type="button" class="text-btn" style={{ marginTop: '8px', alignSelf: 'center' }} onClick={forgot} disabled={busy}>
            Nie pamiętam hasła
          </button>
        )}
      </form>
    </main>
  )
}

/** Ekran z linku „zmień hasło” z maila. */
export function NewPassword() {
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <main class="screen full">
      <Bar title="Nowe hasło" back="/today" />
      <form
        class="panel auth"
        onSubmit={async (e) => {
          e.preventDefault()
          if (pass.length < 8) return setErr('Hasło musi mieć co najmniej 8 znaków.')
          setBusy(true)
          try {
            await setNewPassword(pass)
            toast('Hasło zmienione. Zaloguj się nim w apce na ekranie początkowym.')
            go('/today')
          } catch (x) {
            setErr(errorText(x))
          } finally {
            setBusy(false)
          }
        }}
      >
        <input type="email" name="email" autoComplete="username" value={account.value?.email ?? ''} hidden readOnly />
        <label for="newpass">Nowe hasło</label>
        <input
          id="newpass"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={pass}
          onInput={(e) => setPass((e.target as HTMLInputElement).value)}
          required
        />
        {err && (
          <p class="form-err" role="alert">
            {err}
          </p>
        )}
        <button class="btn primary block" type="submit" disabled={busy}>
          Zapisz hasło
        </button>
      </form>
    </main>
  )
}

import { useEffect } from 'preact/hooks'
import { effect } from '@preact/signals'
import { route } from './lib/router'
import { loaded, settings } from './lib/store'
import { TabBar } from './components/TabBar'
import { Toast } from './components/bits'
import { Today } from './screens/Today'
import { Study } from './screens/Study'
import { Triage } from './screens/Triage'
import { Exercises } from './screens/Exercises'
import { ExGap, ExMatch, ExOrder, ExPinyin, ExRead, ExWrite } from './screens/ExerciseScreens'
import { Mock } from './screens/Mock'
import { Grammar, GrammarDetail } from './screens/Grammar'
import { Words } from './screens/Words'
import { Progress } from './screens/Progress'
import { Settings } from './screens/Settings'
import { Account, NewPassword } from './screens/Account'

function applyTheme(): void {
  const t = settings.value.theme
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0F1519' : '#EDF2EF'))
}

effect(applyTheme)
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)

const FULL = ['/study', '/triage', '/ex/', '/mock', '/grammar/', '/account']

export function App() {
  const r = route.value
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [r])
  if (!loaded.value) return null
  const full = FULL.some((p) => r.startsWith(p))
  let screen
  if (r === '/study') screen = <Study />
  else if (r === '/study/extra') screen = <Study mode="extra" />
  else if (r === '/study/rescue') screen = <Study mode="rescue" />
  else if (r === '/triage') screen = <Triage />
  else if (r === '/ex') screen = <Exercises />
  else if (r === '/ex/match') screen = <ExMatch />
  else if (r === '/ex/gap') screen = <ExGap />
  else if (r === '/ex/read') screen = <ExRead />
  else if (r === '/ex/pinyin') screen = <ExPinyin />
  else if (r === '/ex/write') screen = <ExWrite />
  else if (r === '/ex/order') screen = <ExOrder />
  else if (r.startsWith('/ex/order/')) screen = <ExOrder grammarId={r.slice('/ex/order/'.length)} />
  else if (r === '/mock') screen = <Mock />
  else if (r === '/grammar') screen = <Grammar />
  else if (r.startsWith('/grammar/')) screen = <GrammarDetail id={r.slice('/grammar/'.length)} />
  else if (r === '/words') screen = <Words />
  else if (r === '/progress') screen = <Progress />
  else if (r === '/settings') screen = <Settings />
  else if (r === '/account') screen = <Account />
  else if (r === '/account/password') screen = <NewPassword />
  else screen = <Today />
  return (
    <>
      {screen}
      {!full && <TabBar />}
      <Toast />
    </>
  )
}

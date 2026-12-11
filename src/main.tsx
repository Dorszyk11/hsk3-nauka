import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import './styles.css'
import { App } from './app'
import { loadAll } from './lib/store'
import { syncPlan } from './lib/actions'
import { initCloud } from './lib/cloud'

registerSW({ immediate: true })

if (navigator.storage?.persist) void navigator.storage.persist()

void loadAll().then(() => {
  syncPlan()
  // chmura dopiero po wczytaniu postępu z telefonu, żeby łączyć z aktualnymi danymi
  return initCloud()
})

render(<App />, document.getElementById('app')!)

import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import './styles.css'
import { App } from './app'
import { loadAll } from './lib/store'
import { syncPlan } from './lib/actions'

registerSW({ immediate: true })

if (navigator.storage?.persist) void navigator.storage.persist()

void loadAll().then(() => syncPlan())

render(<App />, document.getElementById('app')!)

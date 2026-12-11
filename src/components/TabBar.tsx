import { go, route } from '../lib/router'

const TABS = [
  { path: '/today', ch: '今', label: 'Dziś' },
  { path: '/ex', ch: '练', label: 'Ćwiczenia' },
  { path: '/grammar', ch: '法', label: 'Gramatyka' },
  { path: '/words', ch: '词', label: 'Słowa' },
  { path: '/progress', ch: '进', label: 'Postępy' },
]

export function TabBar() {
  const r = route.value
  return (
    <div class="tabbar">
      <nav aria-label="Główne sekcje">
        {TABS.map((t) => {
          const active = r === t.path || r.startsWith(t.path + '/')
          return (
            <button key={t.path} class="tab" aria-current={active ? 'page' : undefined} onClick={() => go(t.path)}>
              <span class="cell" aria-hidden="true">
                <span>{t.ch}</span>
              </span>
              {t.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}

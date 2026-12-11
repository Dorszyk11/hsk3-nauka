import { signal } from '@preact/signals'

function current(): string {
  const h = location.hash.replace(/^#/, '')
  return h || '/today'
}

export const route = signal(current())

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    route.value = current()
  })
}

export function go(path: string, replace = false): void {
  if (replace) {
    history.replaceState(null, '', `#${path}`)
    route.value = path
  } else {
    location.hash = path
  }
}

/** W trybie apki nie ma przycisku „wstecz”, więc każdy ekran wraca do znanego rodzica. */
export function back(parent = '/today'): void {
  go(parent)
}

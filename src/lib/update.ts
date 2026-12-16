import { effect, signal } from '@preact/signals'
import { registerSW } from 'virtual:pwa-register'
import { isFull, route } from './router'

/** Nowa wersja jest już pobrana i czeka na przeładowanie. */
const ready = signal(false)

/**
 * Aktualizacje apki. iPhone zwykle tylko wybudza ją z tła, bez pełnego startu, więc nowej wersji trzeba szukać także
 * przy każdym powrocie na ekran. Przeładowanie czeka, aż skończysz lekcję, ćwiczenie albo test próbny.
 */
export function initUpdates(): void {
  registerSW({
    immediate: true,
    onNeedReload: () => {
      ready.value = true
    },
    onRegisteredSW: (_url, reg) => {
      if (!reg) return
      document.addEventListener('visibilitychange', () => {
        // bez internetu sprawdzenie się nie uda: następna próba przy kolejnym powrocie
        if (document.visibilityState === 'visible') void reg.update().catch(() => undefined)
      })
    },
  })
  effect(() => {
    // chwila na dokończenie zapisu ostatniej odpowiedzi na telefonie
    if (ready.value && !isFull(route.value)) setTimeout(() => !isFull(route.value) && location.reload(), 300)
  })
}

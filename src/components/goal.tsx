import { plural } from '../lib/core'

/**
 * Cel na dziś jako segmenty: jeden segment = jedna lekcja. Zrobione pełne, lekcja w toku wypełniona według paska
 * lekcji (`current` 0–1), reszta pusta.
 */
export function GoalBar({ done, left, current }: { done: number; left: number; current?: number }) {
  const total = done + left
  if (total === 0) return null
  const label = `Lekcje na dziś: ${done} z ${total} ${plural(total, 'zrobiona', 'zrobione', 'zrobionych')}`
  return (
    <div class="goal-bar" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => {
        const fill = i < done ? 1 : i === done && current !== undefined ? current : 0
        return (
          <span class={`goal-seg ${fill >= 1 ? 'done' : ''}`} key={i}>
            <i style={{ width: `${Math.round(Math.min(1, fill) * 100)}%` }} />
          </span>
        )
      })}
    </div>
  )
}

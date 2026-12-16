/** Cel na dziś: jedna lekcja jako pasek, w trakcie wypełniony według postępu lekcji (`fill` 0–1). */
export function GoalBar({ fill }: { fill: number }) {
  const pct = Math.round(Math.min(1, fill) * 100)
  const label = `Dzisiejsza lekcja: ${pct >= 100 ? 'zrobiona' : pct > 0 ? `zrobione ${pct}%` : 'do zrobienia'}`
  return (
    <div class="goal-bar" role="img" aria-label={label}>
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

import { useEffect, useRef, useState } from 'preact/hooks'

function useWidth(): [preact.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

function niceMax(v: number): number {
  if (v <= 4) return 4
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

/** Kolumny jednej serii: zaokrąglony koniec 4px, kwadratowa podstawa, odstęp 2px. Stuknięcie pokazuje wartość. */
export function Columns({
  data,
  label,
  unit,
  height = 140,
}: {
  data: { key: string; label: string; value: number }[]
  label: string
  unit: (n: number) => string
  height?: number
}) {
  const [ref, w] = useWidth()
  const [sel, setSel] = useState<number | null>(null)
  const padL = 28
  const padB = 20
  const plotW = Math.max(10, w - padL)
  const plotH = height - padB - 6
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)))
  const slot = plotW / data.length
  const bw = Math.min(24, Math.max(2, slot - 2))
  const y = (v: number) => 6 + plotH - (v / max) * plotH
  const xLabels = new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])
  const shown = sel ?? data.length - 1
  const d = data[shown]
  return (
    <div class="chart-wrap" ref={ref}>
      <div class="chart-tip" aria-live="polite">
        {d && (
          <>
            {d.label}: <b>{unit(d.value)}</b>
          </>
        )}
      </div>
      <svg class="chart" width={w} height={height} role="img" aria-label={label}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line class="grid" x1={padL} x2={w} y1={y(t)} y2={y(t)} />
            <text x={padL - 6} y={y(t) + 4} text-anchor="end">
              {t}
            </text>
          </g>
        ))}
        {data.map((p, i) => {
          const x = padL + i * slot + (slot - bw) / 2
          const h = Math.max(0, y(0) - y(p.value))
          const r = Math.min(4, h, bw / 2)
          const top = y(p.value)
          const path =
            h <= 0
              ? ''
              : `M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y(0)} Z`
          return (
            <g key={p.key} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
              <rect x={padL + i * slot} y={6} width={slot} height={plotH + padB} fill="transparent" />
              {path && <path d={path} class={`bar ${sel !== null && sel !== i ? 'dim' : ''}`} />}
              {xLabels.has(i) && (
                <text x={x + bw / 2} y={height - 4} text-anchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}>
                  {p.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <details class="table">
        <summary>Tabela</summary>
        <table>
          <tbody>
            {data.map((p) => (
              <tr key={p.key}>
                <td>{p.label}</td>
                <td>{unit(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** Linie (najwyżej 2 serie), linia 2px, kropka na końcu z obwódką, podpis na końcu i legenda. */
export function Lines({
  labels,
  series,
  label,
  height = 160,
}: {
  labels: string[]
  series: { name: string; color: string; values: number[] }[]
  label: string
  height?: number
}) {
  const [ref, w] = useWidth()
  const [sel, setSel] = useState<number | null>(null)
  const padL = 34
  const padR = 8
  const padB = 20
  const plotW = Math.max(10, w - padL - padR)
  const plotH = height - padB - 10
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const n = labels.length
  const x = (i: number) => padL + (n <= 1 ? plotW : (i / (n - 1)) * plotW)
  const y = (v: number) => 10 + plotH - (v / max) * plotH
  const shown = sel ?? n - 1
  const onMove = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const i = Math.round(((clientX - r.left - padL) / plotW) * (n - 1))
    setSel(Math.max(0, Math.min(n - 1, i)))
  }
  return (
    <div class="chart-wrap" ref={ref}>
      <div class="chart-tip" aria-live="polite">
        {labels[shown]}:{' '}
        {series.map((s, k) => (
          <span key={s.name}>
            {k > 0 && ' · '}
            {s.name} <b>{s.values[shown]}</b>
          </span>
        ))}
      </div>
      <svg
        class="chart"
        width={w}
        height={height}
        role="img"
        aria-label={label}
        onPointerMove={(e) => onMove(e.clientX, e.currentTarget)}
        onPointerDown={(e) => onMove(e.clientX, e.currentTarget)}
        style={{ touchAction: 'pan-y' }}
      >
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line class="grid" x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} />
            <text x={padL - 6} y={y(t) + 4} text-anchor="end">
              {t}
            </text>
          </g>
        ))}
        <text x={padL} y={height - 4}>
          {labels[0]}
        </text>
        <text x={w - padR} y={height - 4} text-anchor="end">
          {labels[n - 1]}
        </text>
        <line class="cross" x1={x(shown)} x2={x(shown)} y1={10} y2={10 + plotH} />
        {series.map((s) => (
          <g key={s.name}>
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              style={{ stroke: s.color }}
              stroke-width="2"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
            <circle cx={x(shown)} cy={y(s.values[shown])} r="5" style={{ fill: s.color }} class="ring" />
          </g>
        ))}
      </svg>
      <div class="legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color, height: '3px', borderRadius: '2px', width: '14px' }} />
            {s.name}
          </span>
        ))}
      </div>
      <details class="table">
        <summary>Tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Dzień</th>
              {series.map((s) => (
                <th key={s.name}>{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={l + i}>
                <td>{l}</td>
                {series.map((s) => (
                  <td key={s.name}>{s.values[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

// Ikony liniowe 24×24, rysowane kreską w kolorze tekstu.
type P = { class?: string }
const base = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', viewBox: '0 0 24 24', 'aria-hidden': true } as const

export const IClose = (p: P) => (<svg {...base} class={p.class}><path d="M6 6l12 12M18 6L6 18" /></svg>)
export const IBack = (p: P) => (<svg {...base} class={p.class}><path d="M15 5l-7 7 7 7" /></svg>)
export const IChev = (p: P) => (<svg {...base} class={p.class}><path d="M9 5l7 7-7 7" /></svg>)
export const IGear = (p: P) => (
  <svg {...base} class={p.class}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
)
export const ISpeak = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M11 5L6 9H3v6h3l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
)
export const IEye = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)
export const IEyeOff = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20" />
  </svg>
)
export const IUndo = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
)
export const ISearch = (p: P) => (
  <svg {...base} class={p.class}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
)
export const IFlag = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M4 22V4M4 4h12l-2 4 2 4H4" />
  </svg>
)
export const IShare = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M12 3v13M7 8l5-5 5 5" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
)
export const IPlay = (p: P) => (
  <svg {...base} class={p.class}>
    <path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none" />
  </svg>
)

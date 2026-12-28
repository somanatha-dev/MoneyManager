import { useId } from 'react'

const glyphs = {
  wifi: 'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0M12 20h.01',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  gas: 'M9 6V3h6v3M7 20v1m10-1v1M6 12h12M9 6h6q3 0 3 4v7q0 3-3 3H9q-3 0-3-3v-7q0-4 3-4z',
  drop: 'M12 2C8 8 5 10 5 14a7 7 0 0 0 14 0c0-4-3-6-7-12z',
  phone: 'M6 3h12v18H6zM11 18h2',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  wallet:
    'M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7m18 6h-4a2 2 0 1 0 0 4h4',
  chart: 'M4 4v16h16M8 15l4-5 4 2 4-5',
  bars: 'M5 20v-6m7 6V8m7 12V4',
  search: 'M21 21l-4.5-4.5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
  eyeOff:
    'm3 3 18 18M10 6.2a10 10 0 0 1 2-.2c6.5 0 10 6 10 6a16 16 0 0 1-3.5 3.8M6.2 6.2A16 16 0 0 0 2 12s3.5 6 10 6a10 10 0 0 0 4-.8',
  moon: 'M20.8 15A8.7 8.7 0 0 1 9 3.2 9.2 9.2 0 1 0 20.8 15z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19m12-7a5 5 0 1 1-10 0 5 5 0 0 1 10 0z',
  plus: 'M12 5v14M5 12h14',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  up: 'm6 15 6-6 6 6',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  out: 'M6 18 18 6M8 6h10v10',
  in: 'M18 6 6 18M6 8v10h10',
  sliders: 'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M10 4v4m5 2v4m-9 2v4',
  calendar:
    'M7 3v4m10-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1',
  check: 'm5 12 4 4L19 6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
  target: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zm-5 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm-5 0h.01',
  flow: 'M4 6h5c5 0 2 12 7 12h4M4 12h16m-4-3 4 3-4 3',
  pie: 'M10 3a9 9 0 1 0 11 11H10zm4-1v8h8a9 9 0 0 0-8-8z',
  close: 'm6 6 12 12M18 6 6 18',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v10H5zm7 4v2',
  carrot:
    'M14 9c-2-2-4-2-5 0L3 20c-.3.7.3 1.3 1 1l11-6c2-1 2-3 0-5zm1 0 4-5m-2 7 4-1M14 7l1-4M8 12l2 2m2-5 2 2',
  apple: 'M12 7c-3-3-8-2-8 4 0 4 2 9 5 9 1 0 2-1 3-1s2 1 3 1c3 0 5-5 5-9 0-6-5-7-8-4zm0 0c0-3 1-4 4-5',
  dining: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12-18c-4 3-4 7-4 11h4m0-11v18',
  car: 'm5 11 2-5h10l2 5M5 19v2m14-2v2M4 11h16l1 3v5H3v-5zm3 4h.1m9.9 0h.1',
  tag: 'M3 4h8l10 10-7 7L4 11zm5 4h.1',
  bank: 'm3 8 9-5 9 5zM5 20h14M7 11v6m5-6v6m5-6v6',
  edit: 'm14 5 5 5M4 20l4-1 12-12-4-4L4 15z',
  copy: 'M8 8h12v12H8zm8-4H4v12',
  trash: 'M4 6h16M6 6l1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6',
  layers: 'm3 8 9-5 9 5-9 5zm0 4 9 5 9-5M3 16l9 5 9-5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zm-10-1v6m0-10h.01',
  alert: 'M12 3 2 20h20zm0 6v4m0 3h.01',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zm-10-5v5l3 2',
}

export function Icon({ name, size = 18, className }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name] || glyphs.tag} />
    </svg>
  )
}

export function BrandMark() {
  const id = useId()
  return (
    <svg viewBox="0 0 34 25" fill="none" aria-hidden="true">
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="25" x2="34" y2="0">
        <stop stopColor="var(--brand-from)" />
        <stop offset="1" stopColor="var(--brand-to)" />
      </linearGradient>
      <path
        d="M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20"
        stroke={'url(#' + id + ')'}
        strokeWidth="5.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

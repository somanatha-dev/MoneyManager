import { glyphs } from './glyphs.js'

export function Icon({ name, size = 20, weight = 1.75, className }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name] || glyphs.tag} />
    </svg>
  )
}

export function BrandMark() {
  return (
    <svg viewBox="0 0 34 25" fill="none" aria-hidden="true">
      <path
        d="M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20"
        stroke="var(--accent)"
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

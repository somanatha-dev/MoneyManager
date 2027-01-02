const pattern = [9, 13, 7, 16, 11, 19, 8, 14, 10, 21, 12, 8, 17, 9, 13]
const count = 40

// The dial from Home, closed into a ring around the initial of an account in its colour.
export function Ring({ children, colour }) {
  return (
    <div className="ring">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => {
          const angle = (i / count) * Math.PI * 2 - Math.PI / 2
          const length = pattern[i % pattern.length]
          const top = 1 - Math.abs(count / 2 - i) / (count / 2)
          const [from, to] = top < 0.5 ? ['--spend-3', '--spend-2'] : ['--spend-2', '--spend-1']
          const mix = Math.round((top < 0.5 ? top * 2 : top * 2 - 1) * 100)
          return (
            <line
              key={i}
              x1={100 + 66 * Math.cos(angle)}
              y1={100 + 66 * Math.sin(angle)}
              x2={100 + (66 + length) * Math.cos(angle)}
              y2={100 + (66 + length) * Math.sin(angle)}
              stroke={`color-mix(in srgb, var(${to}) ${mix}%, var(${from}))`}
              style={{ animationDelay: i * 14 + 'ms' }}
            />
          )
        })}
      </svg>
      <span style={{ '--colour': colour }}>{children}</span>
    </div>
  )
}

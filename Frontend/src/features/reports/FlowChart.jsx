import { useId } from 'react'

const width = 350
const height = 230
const barWidth = 226
const gapIn = 7

// Places the bars of one side next to each other.
function place(list, unit, gap, start) {
  let x = start
  return list.map((item) => {
    const placed = { ...item, x, size: item.value * unit }
    x += placed.size + gap
    return placed
  })
}

// Places both sides, then joins them: each part takes from the sources in turn.
function layout(incoming, outgoing) {
  const unit = barWidth / outgoing.reduce((all, part) => all + part.value, 0)
  const spare = width - barWidth
  const sources = place(incoming, unit, gapIn, (spare - gapIn * (incoming.length - 1)) / 2)
  const parts =
    outgoing.length === 1
      ? place(outgoing, unit, 0, spare / 2)
      : place(outgoing, unit, spare / (outgoing.length - 1), 0)
  const used = new Map()
  const ribbons = []
  for (const part of parts) {
    let covered = 0
    for (const source of sources) {
      const before = used.get(source.key) || 0
      const taken = Math.min(source.value - before, part.value - covered)
      if (taken <= 0) continue
      ribbons.push({
        key: part.key + source.key,
        part: part.key,
        from: source.x + before * unit,
        to: part.x + covered * unit,
        size: taken * unit,
      })
      used.set(source.key, before + taken)
      covered += taken
    }
  }
  return { sources, parts, ribbons }
}

// Money that came in along the top runs down to what happened to it. Amounts are in the list below.
export function FlowChart({ incoming, outgoing }) {
  const id = useId()
  const { sources, parts, ribbons } = layout(incoming, outgoing)
  return (
    <svg className="flow-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {parts.map(({ key, color }) => (
          <linearGradient key={key} id={id + key} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".2" />
            <stop offset="1" stopColor={color} stopOpacity=".72" />
          </linearGradient>
        ))}
      </defs>
      {sources.map(({ key, x, size }) => (
        <rect key={key} className="flow-source" x={x} width={size} height="10" rx="4" />
      ))}
      {ribbons.map(({ key, part, from, to, size }) => (
        <path
          key={key}
          fill={`url(#${id}${part})`}
          d={`M${from} 14C${from} 129 ${to} 101 ${to} 216H${to + size}C${to + size} 101 ${from + size} 129 ${from + size} 14Z`}
        />
      ))}
      {parts.map(({ key, color, x, size }) => (
        <rect key={key} fill={color} x={x} y={height - 10} width={size} height="10" rx="4" />
      ))}
    </svg>
  )
}

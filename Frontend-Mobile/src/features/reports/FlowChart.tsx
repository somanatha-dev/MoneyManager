import { useId, useState } from 'react'
import { View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import type { FlowPart } from './story'

const height = 210
const gapIn = 7
type Placed = FlowPart & { x: number; size: number }

/** Places the bars of one side next to each other. */
function place(list: FlowPart[], unit: number, gap: number, start: number): Placed[] {
  let x = start
  return list.map((item) => {
    const placed = { ...item, x, size: item.value * unit }
    x += placed.size + gap
    return placed
  })
}

/** Places both sides, then joins them: each part takes from the sources in turn. */
function layout(incoming: FlowPart[], outgoing: FlowPart[], width: number) {
  const bars = width * 0.645
  const unit = bars / outgoing.reduce((all, part) => all + part.value, 0)
  const spare = width - bars
  const sources = place(incoming, unit, gapIn, (spare - gapIn * (incoming.length - 1)) / 2)
  const parts =
    outgoing.length === 1
      ? place(outgoing, unit, 0, spare / 2)
      : place(outgoing, unit, spare / (outgoing.length - 1), 0)
  const used = new Map<string, number>()
  const ribbons: { key: string; part: string; from: number; to: number; size: number }[] = []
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

/** Money that came in along the top runs down to what happened to it. Amounts are in the list below. */
export function FlowChart({ incoming, outgoing }: { incoming: FlowPart[]; outgoing: FlowPart[] }) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const [width, setWidth] = useState(0)
  const { sources, parts, ribbons } = layout(incoming, outgoing, width)
  const low = height - 14
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, marginBottom: 8 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            {parts.map(({ key, color }) => (
              <LinearGradient key={key} id={id + key} x1="0" y1="0" x2="0" y2="1">
                <Stop offset={0} stopColor={color} stopOpacity={0.2} />
                <Stop offset={1} stopColor={color} stopOpacity={0.72} />
              </LinearGradient>
            ))}
          </Defs>
          {sources.map(({ key, x, size, color }) => (
            <Rect key={key} fill={color} x={x} y={0} width={size} height={10} rx={4} />
          ))}
          {ribbons.map(({ key, part, from, to, size }) => (
            <Path
              key={key}
              fill={`url(#${id}${part})`}
              d={`M${from} 14C${from} 118 ${to} 92 ${to} ${low}H${to + size}C${to + size} 92 ${from + size} 118 ${from + size} 14Z`}
            />
          ))}
          {parts.map(({ key, color, x, size }) => (
            <Rect key={key} fill={color} x={x} y={height - 10} width={size} height={10} rx={4} />
          ))}
        </Svg>
      )}
    </View>
  )
}

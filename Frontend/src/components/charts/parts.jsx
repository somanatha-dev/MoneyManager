// Bars whose parts add up to a whole. parts: [{ key, value, color }]
const shares = (parts, hidden) =>
  parts.filter((part) => hidden || part.value > 0).map((part) => ({ ...part, value: hidden ? 1 : part.value }))

export function Ruler({ parts, hidden }) {
  return (
    <div className="ruler" aria-hidden="true">
      {shares(parts, hidden).map(({ key, value, color }) => (
        <span key={key} style={{ flex: `${value} 1 0`, '--part': color }} />
      ))}
    </div>
  )
}

export function SplitBar({ parts, hidden, thin }) {
  return (
    <div className={'split-bar' + (thin ? ' thin' : '')} aria-hidden="true">
      {shares(parts, hidden).map(({ key, value, color }) => (
        <span key={key} style={{ flex: `${value} 1 0`, background: color }} />
      ))}
    </div>
  )
}

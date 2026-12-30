// Running everyday spending against the same limit spread evenly over the month. `first` is the day somebody started in it.
// series: running totals with the origin at index 0, one more item than days so far.
export function PaceChart({ series, limit, count, first = 1, name }) {
  const days = series.slice(1)
  const top = Math.max(limit || 0, ...series, 1) * 1.04
  const x = (day) => ((day - 1) / (count - 1)) * 100
  const y = (amount) => 100 - (amount / top) * 100
  const points = days.map((amount, i) => [x(i + 1), y(amount)])
  if (points.length === 1) points.unshift([0, 100])
  const line = 'M' + points.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L')
  const [endX, endY] = points.at(-1)
  const pace = (day) => y((limit * Math.max(0, day - first + 1)) / count)
  const even = limit ? pace(days.length) : null
  const area = [...points, [endX, 100], [points[0][0], 100]].map((p) => p.map((n) => n.toFixed(2) + '%').join(' '))
  return (
    <div role="img" aria-label={name}>
      <div className="pace">
        <div className="pace-area" style={{ clipPath: `polygon(${area.join(',')})` }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {limit > 0 && <path className="even" d={`M${x(first)} ${pace(first)}L100 ${pace(count)}`} />}
          <path className="glow" d={line} />
          <path className="line" d={line} />
        </svg>
        <i className="pace-now" style={{ left: endX + '%', top: endY + '%' }} />
        {even != null && (
          <>
            <i
              className="pace-gap"
              style={{ left: endX + '%', top: Math.min(even, endY) + '%', height: Math.abs(endY - even) + '%' }}
            />
            <i className="pace-even" style={{ left: endX + '%', top: even + '%' }} />
            {endX > 32 && (
              <span className="pace-label" style={{ right: 103 - endX + '%', top: even + '%' }}>
                Even pace
              </span>
            )}
          </>
        )}
        <i className="pace-dot" style={{ left: endX + '%', top: endY + '%' }} />
      </div>
      <div className="axis" aria-hidden="true">
        {[1, 8, 15, 22, count].map((day) => (
          <span
            key={day}
            className={day === 1 ? 'start' : day === count ? 'end' : undefined}
            style={{ left: x(day) + '%' }}
          >
            {day}
          </span>
        ))}
      </div>
    </div>
  )
}

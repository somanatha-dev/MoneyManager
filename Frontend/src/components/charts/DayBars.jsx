// Bars with the part above plan in a stronger colour. Each bar is a button that picks its period.
// points: [{ key, name, amount, future, none }], axis: [[index, text]]
export function DayBars({ points, plan = 0, axis, picked, pick, fmt, hidden, showTop, name }) {
  const highest = Math.max(plan * 1.35, ...points.map((point) => point.amount || 0), 1)
  const scale = 88 / highest
  const top = points.reduce((best, point, i) => ((point.amount || 0) > (points[best].amount || 0) ? i : best), 0)
  const planTop = plan * scale
  return (
    <div>
      <div className="bars" role="group" aria-label={name} data-picked={picked != null ? '' : undefined}>
        {points.map((point, i) => {
          const amount = point.amount || 0
          const over = !hidden && plan > 0 && amount > plan
          const height = hidden ? 30 : Math.max(1.5, (over ? plan : amount) * scale)
          const style = { animationDelay: i * Math.min(45, 420 / points.length) + 'ms' }
          return (
            <button
              key={point.key}
              type="button"
              disabled={point.future || !!point.none}
              aria-pressed={picked === i}
              aria-label={`${point.name}, ${point.none ?? (point.future ? 'still to come' : fmt(amount))}`}
              onClick={() => pick?.(picked === i ? null : i)}
            >
              {point.future || point.none ? null : amount ? (
                <>
                  <i className={over ? 'square' : ''} style={{ ...style, height: height + '%' }} />
                  {over && (
                    <i
                      className="over"
                      style={{
                        ...style,
                        bottom: `calc(${planTop}% + 2px)`,
                        height: `calc(${(amount - plan) * scale}% - 2px)`,
                      }}
                    />
                  )}
                  {showTop && !hidden && i === top && picked == null && (
                    <b
                      className={i > points.length - 4 && points.length > 10 ? 'end' : ''}
                      style={{ bottom: `calc(${amount * scale}% + 5px)` }}
                    >
                      {fmt(amount)}
                    </b>
                  )}
                </>
              ) : (
                <i className="none" />
              )}
            </button>
          )
        })}
        {plan > 0 && !hidden && <span className="plan-line" style={{ bottom: planTop + '%' }} />}
      </div>
      <Axis marks={axis} count={points.length} />
    </div>
  )
}

function Axis({ marks, count }) {
  return (
    <div className="axis" aria-hidden="true">
      {marks.map(([i, text]) => {
        const edge = count > 10 && (i === 0 ? 'start' : i === count - 1 ? 'end' : '')
        const left = edge === 'start' ? 0 : edge === 'end' ? 100 : ((i + 0.5) / count) * 100
        return (
          <span key={i} className={edge || undefined} style={{ left: left + '%' }}>
            {text}
          </span>
        )
      })}
    </div>
  )
}

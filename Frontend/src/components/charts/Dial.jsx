import { useRef } from 'react'
import { label } from '../../domain/model.js'
import { glyphs } from '../glyphs.js'

// One spoke per day around a 290 degree arc, in a 390 by 324 drawing.
const cx = 195
const cy = 172
const inner = 100
const planLength = 20.5
const longest = 62
const angleOf = (index, count) => -145 + (index * 290) / (count - 1)

function at(angle, radius) {
  const a = (angle * Math.PI) / 180
  return [cx + radius * Math.sin(a), cy - radius * Math.cos(a)].map((n) => +n.toFixed(1))
}
function ring(radius) {
  const [x0, y0] = at(-149, radius)
  const [x1, y1] = at(149, radius)
  return `M${x0} ${y0}A${radius} ${radius} 0 1 1 ${x1} ${y1}`
}
// Days run from the first spending colour to the last as the month goes on.
function tone(index, last) {
  const t = last ? index / last : 1
  return t < 0.5
    ? `color-mix(in srgb, var(--spend-2) ${Math.round(t * 200)}%, var(--spend-1))`
    : `color-mix(in srgb, var(--spend-3) ${Math.round(t * 200 - 100)}%, var(--spend-2))`
}

function Spoke({ angle, from = inner, length, className, color, dim, delay }) {
  const [x1, y1] = at(angle, from)
  const [x2, y2] = at(angle, inner + 90)
  return (
    <line
      {...{ x1, y1, x2, y2 }}
      className={'dial-spoke ' + (className || '')}
      stroke={color}
      style={{
        strokeDasharray: `${Math.max(0.1, length).toFixed(1)} 200`,
        opacity: dim || undefined,
        animationDelay: delay + 'ms',
      }}
    />
  )
}

export function Dial({ month, spent, count, plan, room = 0, marks = [], picked, pick, hidden, children, name }) {
  const dragging = useRef(false)
  const today = spent.length - 1
  const focus = picked ?? today
  const unit = planLength / (plan || Math.max(1, ...spent) / 2)
  const lengthOf = (amount) => (hidden ? 12 : Math.min(longest, amount * unit))
  const roomLength = hidden ? 12 : Math.max(3, Math.min(longest, room * unit))

  function follow(event) {
    const box = event.currentTarget.ownerSVGElement.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * 390 - cx
    const y = ((event.clientY - box.top) / box.height) * 324 - cy
    const angle = Math.max(-145, Math.min(145, (Math.atan2(x, -y) * 180) / Math.PI))
    const index = Math.min(today, Math.round(((angle + 145) * (count - 1)) / 290))
    pick(index === today ? null : index)
  }

  return (
    <div className="dial">
      <svg viewBox="0 0 390 324" role="img" aria-label={name}>
        {plan > 0 && <path className="dial-ring" d={ring(inner + planLength)} />}
        {Array.from({ length: count }, (_, i) => {
          const angle = angleOf(i, count)
          const delay = i * 12
          if (i > today) {
            if (!room) return <Spoke key={i} {...{ angle, delay }} length={0} className="dial-zero" />
            return (
              <g key={i}>
                <Spoke {...{ angle, delay }} length={roomLength} className="dial-room" dim={0.26} />
                <Spoke {...{ angle, delay }} from={inner + roomLength} length={0} className="dial-room" />
              </g>
            )
          }
          if (!spent[i]) return <Spoke key={i} {...{ angle, delay }} length={0} className="dial-zero" />
          const length = lengthOf(spent[i])
          const dim = picked != null && picked !== i ? 0.38 : 0
          const [x1, y1] = at(angle, inner)
          const [x2, y2] = at(angle, inner + length)
          return (
            <g key={i}>
              {i === focus && <line {...{ x1, y1, x2, y2 }} className="dial-glow" stroke={tone(i, today)} />}
              <Spoke {...{ angle, delay, dim }} length={length} color={tone(i, today)} />
              {plan > 0 && !hidden && length > planLength + 1 && (
                <Spoke
                  {...{ angle, dim }}
                  from={inner + planLength + 1}
                  length={length - planLength - 1}
                  className="dial-over"
                  delay={delay + 260}
                />
              )}
            </g>
          )
        })}
        {marks.map(({ day, icon }) => {
          const [x, y] = at(angleOf(day - 1, count), inner + roomLength + 21)
          return (
            <g className="dial-mark" key={day}>
              <circle cx={x} cy={y} r="11" />
              <path transform={`translate(${x - 7} ${y - 7}) scale(.5833)`} d={glyphs[icon] || glyphs.tag} />
            </g>
          )
        })}
        {today >= 0 && (
          <text
            className="dial-day"
            x={at(angleOf(focus, count), inner + lengthOf(spent[focus] || 0) + 21)[0]}
            y={at(angleOf(focus, count), inner + lengthOf(spent[focus] || 0) + 21)[1] + 4.5}
          >
            {focus + 1}
          </text>
        )}
        {pick && (
          <path
            className="dial-touch"
            d={ring(inner + 30)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              dragging.current = true
              follow(event)
            }}
            onPointerMove={(event) => dragging.current && follow(event)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
          />
        )}
      </svg>
      {children}
      {pick && today > 0 && (
        <input
          className="dial-range"
          type="range"
          min="1"
          max={today + 1}
          value={focus + 1}
          aria-label="Day of the month"
          aria-valuetext={label(month + '-' + String(focus + 1).padStart(2, '0'), {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
          onChange={(event) => {
            const index = Number(event.target.value) - 1
            pick(index === today ? null : index)
          }}
        />
      )}
    </div>
  )
}

export function DialCentre({ above, figure, below }) {
  // ₹1,34,045 and even ₹1,01,34,045 have to fit between the strokes.
  const size = [14.5, 12.4, 10.4, 10.4, 9][figure.length - 6] ?? (figure.length > 10 ? 8 : 16)
  return (
    <div className="dial-centre">
      <span>{above}</span>
      <strong style={{ fontSize: size + 'cqi' }}>{figure}</strong>
      <span>{below}</span>
    </div>
  )
}

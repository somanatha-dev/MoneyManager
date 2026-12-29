import { useApp } from '../../app/context.js'
import { nextPayday } from '../../domain/allowance.js'
import { datePart, effective, label, shift } from '../../domain/model.js'

const length = 35
const gapBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)

// Large screens: today, payday and every bill on one line of 35 days.
export function NextWeeks() {
  const { db, items, today, fmt } = useApp()
  const payday = nextPayday(db, today)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const points = [
    { day: today, name: 'Today', text: label(today), kind: 'now' },
    ...items
      .filter((item) => item.due > today)
      .map((item) => ({
        day: item.due,
        name: item.b.name,
        text: item.amount ? (item.estimate ? 'about ' : '') + fmt(item.amount) : 'no price yet',
      })),
    ...(payday ? [{ day: payday, name: 'Payday', text: salary ? fmt(salary, true) : '', kind: 'pay' }] : []),
  ]
    .map((point) => ({ ...point, at: gapBetween(today, point.day) }))
    .filter((point) => point.at <= length)
    .sort((a, b) => a.at - b.at)
  // Close neighbours drop to a second line so their names never touch.
  let clear = -9
  let lowered = false
  for (const point of points) {
    lowered = point.at - clear < 5 && !lowered
    point.low = lowered
    clear = point.at
  }
  return (
    <section className="card next-weeks rail-only">
      <h2 className="heading">The next five weeks</h2>
      <ol className="weeks-line">
        <li
          className="weeks-until"
          aria-hidden="true"
          style={{ '--at': payday ? gapBetween(today, payday) / length : 0 }}
        />
        {points.map((point) => (
          <li
            key={point.name + point.day}
            data-kind={point.kind}
            data-low={point.low || undefined}
            data-end={point.at > length - 5 || undefined}
            style={{ '--at': point.at / length }}
          >
            <strong>{point.name}</strong>
            <small>{point.text}</small>
            <i />
          </li>
        ))}
        {Array.from({ length: length + 1 }, (_, i) => (
          <li
            key={i}
            aria-hidden="true"
            className="weeks-tick"
            data-week={i % 7 === 0 || undefined}
            style={{ '--at': i / length }}
          />
        ))}
      </ol>
      <p className="sr-only">Up to {label(shift(today, length))}.</p>
    </section>
  )
}

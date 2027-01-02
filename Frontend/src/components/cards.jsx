import { label } from '../domain/model.js'

// The one card per screen that stands out from its ground, with the button strip on its edge.
// "flip" always takes the opposite colours. "paper" stays white beside the navy hero in light mode.
export function Standout({ ground = 'flip', className = '', children, strip }) {
  return (
    <div className={'standout ' + className} data-ground={ground}>
      <section className="card star">{children}</section>
      {strip}
    </div>
  )
}

export function Strip({ children, label: name, tall }) {
  return (
    <div className={'strip' + (tall ? ' tall' : '')} role="group" aria-label={name}>
      {children}
    </div>
  )
}

export function CardHead({ title, children }) {
  return (
    <div className="card-head">
      <h2 className="heading">{title}</h2>
      {children}
    </div>
  )
}

/** A day as a leaf of a calendar, so that nobody has to work out which month it is in. */
export function DayStamp({ day, warn }) {
  return (
    <time className={'day-stamp' + (warn ? ' warn' : '')} dateTime={day}>
      <span className="leaf-month">{label(day, { month: 'short' }).slice(0, 3)}</span>
      <b>{Number(day.slice(-2))}</b>
      <span>{label(day, { weekday: 'short' })}</span>
    </time>
  )
}

/** Above the days of one month in a list, with what they come to. */
export function MonthHead({ title, amount }) {
  return (
    <div className="month-head">
      <h3 className="heading small">{title}</h3>
      {amount && <small>{amount}</small>}
    </div>
  )
}

export function Payday({ day, children, amount }) {
  return (
    <div className="payday">
      <DayStamp day={day} />
      <span className="row-text">{children}</span>
      <span className="row-amount">{amount}</span>
    </div>
  )
}

export function Avatar({ name, tint, off, small }) {
  return (
    <span
      className={'avatar ' + (tint ? 'tint-' + tint : 'me') + (off ? ' off' : '') + (small ? ' small' : '')}
      aria-hidden="true"
    >
      {name}
    </span>
  )
}

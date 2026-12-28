import { useApp } from '../app/context.js'
import { Icon } from './icons.jsx'
import { advance, datePart, monthName } from '../domain/model.js'

export function IconButton({ icon, label: title, className = '', ...props }) {
  return (
    <button
      className={'icon-button ' + className}
      type="button"
      aria-label={title}
      title={title}
      {...props}
    >
      <Icon name={icon} />
    </button>
  )
}

export function Segments({ values, value, select, label, icons = [] }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {values.map((item, index) => (
        <button key={item} type="button" aria-pressed={value === item} onClick={() => select(item)}>
          {icons[index] && <Icon name={icons[index]} size={16} />}
          <span>{item}</span>
        </button>
      ))}
    </div>
  )
}

export function MonthControl() {
  const { month, today, goMonth, open } = useApp()
  return (
    <div className="month-control">
      <IconButton label="Previous month" icon="left" onClick={() => goMonth(advance(month, -1))} />
      <button type="button" className="month-label" onClick={() => open('month')}>
        <Icon name="calendar" size={17} />
        {monthName(month)}
        <Icon name="down" size={15} />
      </button>
      <IconButton
        label="Next month"
        icon="right"
        disabled={month >= datePart(today)}
        onClick={() => goMonth(advance(month, 1))}
      />
    </div>
  )
}

export function Bar({ value, color = 'var(--accent)' }) {
  return (
    <span className="bar" aria-hidden="true">
      <span style={{ width: Math.max(0, Math.min(100, value || 0)) + '%', background: color }} />
    </span>
  )
}

export function Pair({ name, value, onClick, className = '' }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'pair ' + className} onClick={onClick} type={onClick ? 'button' : undefined}>
      <span>{name}</span>
      <strong>
        {value}
        {onClick && <Icon name="right" size={15} />}
      </strong>
    </Tag>
  )
}

export function Empty({ children, icon = 'wallet' }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={21} />
      </span>
      {children}
    </div>
  )
}

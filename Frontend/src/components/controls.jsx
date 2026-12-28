import { Icon } from './icons.jsx'

export function IconButton({ icon, label, className = '', size, ...props }) {
  return (
    <button className={'icon-button ' + className} type="button" aria-label={label} title={label} {...props}>
      <Icon name={icon} size={size || 21} />
    </button>
  )
}

export function Segments({ values, value, select, label }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {values.map((item) => (
        <button key={item} type="button" aria-pressed={value === item} onClick={() => select(item)}>
          {item}
        </button>
      ))}
    </div>
  )
}

export function Switch({ on, label, change }) {
  return (
    <button className="switch" type="button" role="switch" aria-checked={on} aria-label={label} onClick={change}>
      <span />
    </button>
  )
}

export function Stepper({ children, less, more, lessLabel, moreLabel, atStart, atEnd }) {
  return (
    <div className="stepper">
      <IconButton icon="minus" label={lessLabel} onClick={less} disabled={atStart} />
      <strong aria-live="polite">{children}</strong>
      <IconButton icon="plus" label={moreLabel} onClick={more} disabled={atEnd} />
    </div>
  )
}

export function Pair({ name, value, onClick, total }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'pair' + (total ? ' total' : '')} onClick={onClick} type={onClick ? 'button' : undefined}>
      <span>{name}</span>
      <strong>
        {value}
        {onClick && <Icon name="right" size={17} />}
      </strong>
    </Tag>
  )
}

export function Empty({ children, icon = 'wallet' }) {
  return (
    <div className="empty">
      <span className="tile">
        <Icon name={icon} />
      </span>
      <p>{children}</p>
    </div>
  )
}

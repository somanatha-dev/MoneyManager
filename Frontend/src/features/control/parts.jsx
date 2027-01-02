import { Stepper } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { nextNumber, perText } from '../../domain/rules.js'

/** One number with its two buttons. `number` is its id in domain/rules.js. */
export function NumberRow({ number, name, text, value, highest, change }) {
  return (
    <div className="number-row">
      <span className="row-text">
        {name}
        {text && <small>{text}</small>}
      </span>
      <Stepper
        lessLabel={`${name}: less`}
        moreLabel={`${name}: more`}
        atStart={value <= 1}
        atEnd={value >= highest}
        less={() => change(nextNumber(value, -1, highest))}
        more={() => change(nextNumber(value, 1, highest))}
      >
        {value} <small>{perText(number)}</small>
      </Stepper>
    </div>
  )
}

/** How much of something there is, as a bar. `few` is for a number that is too small to say, so its bar has no clear end. */
export function Meter({ icon, name, text, share, tight, few, note }) {
  return (
    <div className={'meter' + (tight ? ' tight' : '')}>
      <span className="tile">
        <Icon name={icon} />
      </span>
      <div>
        <p>
          <strong>{name}</strong>
          <span>{text}</span>
        </p>
        <span className="meter-bar" aria-hidden="true">
          {share > 0 && <i className={few ? 'few' : undefined} style={{ width: Math.max(2, share * 100) + '%' }} />}
        </span>
        {note && <small>{note}</small>}
      </div>
    </div>
  )
}

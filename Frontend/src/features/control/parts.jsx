import { Stepper } from '../../components/controls.jsx'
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

import { AmountInput } from '../../components/fields.jsx'
import { Pair } from '../../components/controls.jsx'
import { money } from '../../domain/model.js'

export function Amount({ label, ...props }) {
  return (
    <div className="field">
      <span className="field-name">{label}</span>
      <AmountInput label={label} {...props} />
    </div>
  )
}

export function Metric({ label, value }) {
  return <Pair name={label} value={value == null ? 'Not set' : money(value)} />
}

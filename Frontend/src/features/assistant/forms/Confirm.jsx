import { useApp } from '../../../app/context.js'
import { FormError } from '../../../components/fields.jsx'

export function Confirm({ form, label, save }) {
  const { error } = useApp()
  return (
    <div className="commit">
      <FormError>{form.problem || error}</FormError>
      <div className="buttons">
        <button type="button" className="btn" onClick={form.discard}>
          {form.prepared ? 'Don’t save' : 'Cancel'}
        </button>
        <button type="button" className="btn primary" onClick={() => form.confirm(save)}>
          {label}
        </button>
      </div>
    </div>
  )
}

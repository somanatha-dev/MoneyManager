import { useId, cloneElement } from 'react'
import { useApp } from '../app/context.js'
import { Icon } from './icons.jsx'

export function Field({ label: title, children, hint }) {
  const id = useId()
  const hintId = hint ? id + '-hint' : undefined
  return (
    <div className="field">
      <label htmlFor={id}>{title}</label>
      {cloneElement(children, { id, 'aria-describedby': hintId })}
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  )
}

export function AmountInput({ value, change, label: title, focus, placeholder = '0.00', ...props }) {
  const { prefs } = useApp()
  return (
    <span className="amount-input">
      <span aria-hidden="true">₹</span>
      <input
        {...props}
        aria-label={title}
        data-focus={focus ? '' : undefined}
        type={prefs.hidden ? 'password' : 'text'}
        data-long={value?.length > 8 ? '' : undefined}
        inputMode="decimal"
        autoComplete={prefs.hidden ? 'new-password' : 'off'}
        maxLength={15}
        placeholder={placeholder}
        value={value}
        onChange={(event) => change(event.target.value.replaceAll(',', ''))}
      />
    </span>
  )
}

export function FormError({ children }) {
  return children ? (
    <p className="form-error" role="alert">
      <Icon name="alert" size={17} />
      {children}
    </p>
  ) : null
}

export function Query({ value, change, focus = false }) {
  const { prefs } = useApp()
  return (
    <div className="search-field">
      <Icon name="search" />
      <input
        type="search"
        aria-label="Search transactions"
        data-focus={focus ? '' : undefined}
        value={value}
        placeholder={
          prefs.hidden
            ? 'Search notes or categories'
            : 'Search transactions'
        }
        autoComplete="off"
        onChange={(event) => change(event.target.value)}
      />
    </div>
  )
}

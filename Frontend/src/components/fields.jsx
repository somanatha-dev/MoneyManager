import { cloneElement, useId, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../app/context.js'
import { grouped, typeAmount } from '../domain/model.js'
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

/**
 * The field itself, with commas in the number while it is typed. Whoever uses it only ever sees the number without them.
 * While amounts are hidden there are no commas, because the dots would show where they are.
 */
export function AmountBox({ value, change, ...props }) {
  const { prefs } = useApp()
  const input = useRef(null)
  const [caret, setCaret] = useState(null)
  // Otherwise the cursor would jump to the end as soon as a comma comes or goes.
  useLayoutEffect(() => {
    if (caret && document.activeElement === input.current) input.current.setSelectionRange(caret.at, caret.at)
  }, [caret])
  const shown = prefs.hidden ? value : grouped(value)
  return (
    <input
      {...props}
      ref={input}
      type={prefs.hidden ? 'password' : 'text'}
      autoComplete={prefs.hidden ? 'new-password' : 'off'}
      // Up to ten digits with their commas, and the paise
      maxLength={18}
      value={shown}
      onChange={({ target, nativeEvent }) => {
        const forward = nativeEvent.inputType === 'deleteContentForward'
        const typed = typeAmount(value, target.value, target.selectionStart, forward)
        if (!prefs.hidden) setCaret({ at: typed.caret })
        change(typed.raw)
      }}
    />
  )
}

export function AmountInput({ value, change, label: title, focus, placeholder = '0.00', ...props }) {
  return (
    <span className="amount-input">
      <span aria-hidden="true">₹</span>
      <AmountBox
        {...props}
        aria-label={title}
        data-focus={focus ? '' : undefined}
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        change={change}
      />
    </span>
  )
}

/** The one amount that a dialog is about. */
export function BigAmount({ value, change, label: title, focus, inputMode = 'decimal', className = '' }) {
  const { prefs } = useApp()
  return (
    <label className={('big-amount ' + className).trim()} data-long={value.length > 5 || undefined}>
      <span aria-hidden="true">₹</span>
      <span className="typed">
        {/* Gives the field its width, so that the amount stays in the middle and its cursor right behind it. */}
        <span className="typed-width" aria-hidden="true">
          {(prefs.hidden ? '•'.repeat(value.length) : grouped(value)) || '0'}
        </span>
        <AmountBox
          aria-label={title}
          data-focus={focus ? '' : undefined}
          inputMode={inputMode}
          placeholder="0"
          value={value}
          change={change}
        />
      </span>
    </label>
  )
}

export function FormError({ children }) {
  return children ? (
    <p className="form-error" role="alert">
      <Icon name="alert" />
      {children}
    </p>
  ) : null
}

export function Query({ value, change, focus = false }) {
  return (
    <div className="search-field">
      <Icon name="search" />
      <input
        type="search"
        aria-label="Search entries"
        data-focus={focus ? '' : undefined}
        value={value}
        placeholder="Search notes, amounts or categories"
        autoComplete="off"
        onChange={(event) => change(event.target.value)}
      />
    </div>
  )
}

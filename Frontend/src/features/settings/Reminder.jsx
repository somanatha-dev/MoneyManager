import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { reminderCommand } from '../../domain/commands.js'

export function Reminder() {
  const { db, today, open, save, close, error } = useApp()
  const [time, setTime] = useState(db.reminder)
  const [enabled, setEnabled] = useState(db.enabled)
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        if (
          time &&
          save(
            { ...db, reminder: time, enabled },
            'Nightly review saved.',
            reminderCommand({ reminder: time, enabled })
          )
        )
          close()
      }}
    >
      <div className="row">
        <span className="row-text">
          <strong>Ask me every night</strong>
          <small>Is anything missing from today?</small>
        </span>
        <Switch on={enabled} label="Ask me every night" change={() => setEnabled(!enabled)} />
      </div>
      <Field label="Time (IST)">
        <input type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
      </Field>
      <p>It shows while MoneyManager is open. It can’t reach you when the app is closed yet.</p>
      <FormError>{error}</FormError>
      <div className="buttons">
        <button className="btn primary">Save</button>
        <button type="button" className="btn" onClick={() => open('review', { date: today, preview: true })}>
          See how it looks
        </button>
      </div>
    </form>
  )
}

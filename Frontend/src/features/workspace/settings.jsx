import { useState } from 'react'
import { chartModes, homeDefaults, useApp } from '../../app/context.js'
import { Segments } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { datePart } from '../../domain/model.js'

export function Workspace() {
  const { demo, switchProfile, open, begin, hasLedger, changePrefs, toggleTheme, prefs } = useApp()
  return (
    <div className="form">
      <p>Demo and personal entries are stored separately in this browser.</p>
      <button type="button" className="choice" onClick={() => switchProfile('demo')}>
        <span className="section-icon">
          <Icon name="chart" />
        </span>
        <span>
          <strong>Demo workspace</strong>
          <small>Explore a fictional month of salary and spending.</small>
        </span>
        <Icon name={demo ? 'check' : 'right'} />
      </button>
      <button
        type="button"
        className="choice"
        onClick={() => (demo ? begin() : switchProfile('personal'))}
      >
        <span className="section-icon">
          <Icon name="user" />
        </span>
        <span>
          <strong>Personal workspace</strong>
          <small>Use your own entries and monthly plan.</small>
        </span>
        <Icon name={demo ? 'right' : 'check'} />
      </button>
      <button type="button" className="btn primary" onClick={() => (demo ? begin() : open('setup'))}>
        {demo ? (hasLedger ? 'Open my ledger' : 'Start with my own numbers') : 'Edit my starting plan'}
      </button>
      <div>
        <button className="choice" onClick={() => location.replace('#Preview/Home')}>
          <span>AI preview<small>Ask your finances using a disposable sample</small></span>
          <Icon name="right" />
        </button>
        <button className="choice" onClick={() => open('search')}>
          Search entries
          <Icon name="search" />
        </button>
        {['categories', 'reminder', 'custom'].map((kind, i) => (
          <button className="choice" key={kind} onClick={() => open(kind)}>
            {['Manage categories', 'Nightly review', 'Customise Home'][i]}
            <Icon name="right" />
          </button>
        ))}
        <button className="choice" onClick={() => changePrefs({ hidden: !prefs.hidden })}>
          {prefs.hidden ? 'Show' : 'Hide'} amounts
          <Icon name="eye" />
        </button>
        <button className="choice" onClick={toggleTheme}>
          Use {prefs.theme === 'dark' ? 'light' : 'dark'} theme
          <Icon name="moon" />
        </button>
      </div>
      <small>Saved in this browser on this device.</small>
    </div>
  )
}

export function MonthPicker() {
  const { month, today, goMonth, close } = useApp()
  const [value, setValue] = useState(month)
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        if (value && value <= datePart(today)) {
          goMonth(value)
          close()
        }
      }}
    >
      <Field label="Month">
        <input
          data-focus=""
          type="month"
          value={value}
          max={datePart(today)}
          required
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
      <div className="buttons">
        <button className="btn primary" type="submit">
          Go to month
        </button>
        <button
          className="btn secondary"
          type="button"
          onClick={() => {
            goMonth(datePart(today))
            close()
          }}
        >
          Current month
        </button>
      </div>
    </form>
  )
}

export function Customise() {
  const { prefs, changePrefs, setMode, close } = useApp()
  const [settings, setSettings] = useState({
    chart: prefs.chart,
    dayFirst: prefs.dayFirst,
    showDay: prefs.showDay,
    showInsights: prefs.showInsights,
  })
  const adjust = (change) => setSettings({ ...settings, ...change })
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        changePrefs(settings)
        setMode(settings.chart)
        close()
      }}
    >
      <div className="priority-field">
        <h3>Starting chart</h3>
        <Segments
          label="Starting chart"
          values={chartModes}
          value={settings.chart}
          select={(chart) => adjust({ chart })}
        />
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={settings.showDay}
          onChange={(event) => adjust({ showDay: event.target.checked })}
        />
        Show daily activity
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={settings.showInsights}
          onChange={(event) => adjust({ showInsights: event.target.checked })}
        />
        Show review and plan alerts
      </label>
      <div className="priority-field">
        <h3>Daily activity on desktop</h3>
        <Segments
          label="Daily activity position"
          values={['Side by side', 'Above chart']}
          value={settings.dayFirst ? 'Above chart' : 'Side by side'}
          select={(value) => adjust({ dayFirst: value === 'Above chart' })}
        />
      </div>
      <div className="buttons">
        <button className="btn primary" type="submit">
          Apply layout
        </button>
        <button className="btn secondary" type="button" onClick={() => setSettings(homeDefaults)}>
          Reset defaults
        </button>
      </div>
    </form>
  )
}

export function Reminder() {
  const { db, today, open, save, close, error } = useApp()
  const [time, setTime] = useState(db.reminder)
  const [enabled, setEnabled] = useState(db.enabled)
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        if (time && save({ ...db, reminder: time, enabled }, 'Reminder settings saved.')) close()
      }}
    >
      <label className="checkbox">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Remind me to review in the app
      </label>
      <Field label="Reminder time (India Standard Time)">
        <input type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
      </Field>
      <div className="reminder-preview">
        <span className="section-icon">
          <Icon name="bell" />
        </span>
        <div>
          <small>Reminder preview</small>
          <strong>Review today’s entries</strong>
        </div>
      </div>
      <p className="form-hint">
        Reminders appear while the app is open. Guaranteed delivery while it’s closed requires push
        support.
      </p>
      <FormError>{error}</FormError>
      <div className="buttons">
        <button type="submit" className="btn primary">
          Save reminder
        </button>
        <button
          type="button"
          className="btn secondary"
          onClick={() => open('review', { date: today, preview: true })}
        >
          Preview review
        </button>
      </div>
    </form>
  )
}

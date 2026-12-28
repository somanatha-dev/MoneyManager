import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { Field } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { scenarios } from './sample.js'

const switches = {
  assistance: 'Assistance',
  categoryHints: 'Category suggestions',
  insights: 'Home observations',
  recurring: 'Recurring suggestions',
}
const shortcuts = {
  search: 'Search entries',
  custom: 'Arrange Home',
  categories: 'Categories',
  reminder: 'Nightly review',
}

function RememberedCategories() {
  const { assist, db } = useApp()
  const { rules, setRules } = assist
  const terms = Object.entries(rules)
  function forget(term) {
    const next = { ...rules }
    delete next[term]
    setRules(next)
  }
  return (
    <section>
      <h3 className="heading small">Remembered categories</h3>
      {!terms.length && <p className="sub">Correct a suggestion on an entry to remember it here.</p>}
      {terms.map(([term, id]) => (
        <div className="ai-clearable" key={term}>
          <Field label={term}>
            <select value={id} onChange={(event) => setRules({ ...rules, [term]: event.target.value })}>
              {db.cats
                .filter((cat) => !cat.archived || cat.id === id)
                .map((cat) => (
                  <option key={cat.id} disabled={cat.archived} value={cat.id}>
                    {cat.name}
                    {cat.archived ? ' (archived)' : ''}
                  </option>
                ))}
            </select>
          </Field>
          <button type="button" className="text-button" onClick={() => forget(term)}>
            Remove
          </button>
        </div>
      ))}
    </section>
  )
}

function StartOver() {
  const { assist } = useApp()
  const [scenario, choose] = useState(assist.scenario)
  const [pending, confirm] = useState('')
  const reset = pending === 'reset'
  function proceed() {
    if (reset) return assist.reset(scenario)
    assist.chats.clear()
    confirm('')
  }
  return (
    <>
      <Field label="Sample scenario" hint="Your own workspaces are not changed.">
        <select
          value={scenario}
          onChange={(event) => {
            choose(event.target.value)
            confirm('')
          }}
        >
          {scenarios.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </Field>
      {pending && (
        <p>{reset ? `Discard preview changes and open ${scenario}?` : 'Delete all conversations and drafts?'}</p>
      )}
      <div className="buttons">
        <button type="button" className="btn" onClick={() => confirm(pending ? '' : 'history')}>
          {pending ? 'Cancel' : 'Clear history'}
        </button>
        <button
          type="button"
          className={pending ? 'btn primary' : 'btn'}
          onClick={pending ? proceed : () => confirm('reset')}
        >
          {pending ? (reset ? 'Confirm reset' : 'Confirm clear') : 'Reset preview'}
        </button>
      </div>
    </>
  )
}

export function Settings() {
  const { assist, prefs, changePrefs, open } = useApp()
  return (
    <div className="form ai-form">
      <p>
        A made-up ledger on 27 Dec 2026, 9:30 pm. Answers are scripted, in English. Changes and
        conversations are lost when you leave, reset or reload.
      </p>
      {assist.active && (
        <button type="button" className="btn primary" onClick={() => assist.panel('setup')}>
          Set up from a sentence
        </button>
      )}
      <div>
        {Object.entries(switches).map(([key, title]) => {
          if (!assist.active && key !== 'assistance') return null
          return (
            <div key={key} className="choice">
              <span>{title}</span>
              <Switch on={prefs[key]} label={title} change={() => changePrefs({ [key]: !prefs[key] })} />
            </div>
          )
        })}
      </div>
      <RememberedCategories />
      <div>
        {Object.entries(shortcuts).map(([kind, title]) => (
          <button key={kind} type="button" className="choice" onClick={() => open(kind)}>
            {title}
            <Icon name="right" size={18} />
          </button>
        ))}
      </div>
      <StartOver />
    </div>
  )
}

import { useState } from 'react'
import { chartModes, homeDefaults, useApp } from '../../app/context.js'
import { FormError } from '../../components/fields.jsx'
import { Segments, Switch } from '../../components/controls.jsx'

const positions = ['Next bills', 'Today’s entries']

export function HomeLayout() {
  const { prefs, changePrefs, close, online, error } = useApp()
  const { chart, dayFirst, showDay, showInsights } = prefs
  const [draft, setDraft] = useState({ chart, dayFirst, showDay, showInsights })
  const change = (patch) => setDraft({ ...draft, ...patch })
  const toggles = [
    ['showDay', 'Today’s entries', 'The list for the day'],
    ['showInsights', 'Things to check', 'Late bills, salary and empty days'],
  ]
  return (
    <form
      className="form"
      onSubmit={async (event) => {
        event.preventDefault()
        if ((await changePrefs(draft)) !== false) close()
      }}
    >
      <div className="field">
        <span className="field-name">Chart</span>
        <Segments label="Chart" values={chartModes} value={draft.chart} select={(value) => change({ chart: value })} />
      </div>
      <div>
        {toggles.map(([key, name, text]) => (
          <div className="row" key={key}>
            <span className="row-text">
              <strong>{name}</strong>
              <small>{text}</small>
            </span>
            <Switch on={draft[key]} label={name} change={() => change({ [key]: !draft[key] })} />
          </div>
        ))}
      </div>
      <div className="field">
        <span className="field-name">Show first</span>
        <Segments
          label="Which card comes first"
          values={positions}
          value={positions[draft.dayFirst ? 1 : 0]}
          select={(value) => change({ dayFirst: value === positions[1] })}
        />
      </div>
      {online && <FormError>{error}</FormError>}
      <div className="buttons">
        <button className="btn primary">Save</button>
        <button type="button" className="btn" onClick={() => setDraft(homeDefaults)}>
          Reset
        </button>
      </div>
    </form>
  )
}

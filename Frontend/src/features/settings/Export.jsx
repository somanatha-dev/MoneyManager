import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Segments, Switch } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { bytesOf, canExport, exportDays, exportPeriods, exportsLeft, exportsOff } from '../../domain/exports.js'

function save({ name, type, file }) {
  const url = URL.createObjectURL(new Blob([bytesOf(file)], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A report to print or to send. The server makes the file, and this browser only saves it. */
export function Export() {
  const { accounts, assist, today, setToast } = useApp()
  const { exports: files } = accounts
  const periods = exportPeriods(today)
  const [chosen, choose] = useState('month')
  const [own, setOwn] = useState(periods[0])
  const [format, setFormat] = useState('PDF')
  const [entries, setEntries] = useState(false)
  const [state, setState] = useState(null)
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => {
    let here = true
    files.state().then(
      (found) => here && setState(found),
      (error) => here && setMessage(error.message)
    )
    return () => void (here = false)
    // Once, when the sheet opens. Making a file brings the new state along.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { from, to } = periods.find(({ id }) => id === chosen) ?? own
  const isPdf = format === 'PDF'

  const make = () =>
    run(async () => {
      const made = await files.make({ from, to, format: format.toLowerCase(), entries: isPdf && entries })
      setState(made)
      save(made)
      setToast({ message: 'The file is in your downloads.' })
    })

  const off = exportsOff(state)
  if (off)
    return (
      <p className="note off-for-now" role="status">
        <Icon name="pause" size={18} />
        <span>{off}</span>
      </p>
    )
  return (
    <div className="form">
      <p>A report with every total, to print, to keep or to send to an accountant.</p>
      <div className="chips" role="group" aria-label="Which time">
        {[...periods, { id: 'own', name: 'Other days' }].map(({ id, name }) => (
          <button
            type="button"
            className="chip"
            key={id}
            aria-pressed={chosen === id}
            onClick={() => {
              if (id === 'own') setOwn({ from, to })
              choose(id)
              setMessage('')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {chosen === 'own' ? (
        <div className="form-grid">
          {['From', 'To'].map((name, i) => (
            <label className="field" key={name}>
              <span className="field-name">{name}</span>
              <input
                type="date"
                min={i ? from : undefined}
                max={i ? today : to}
                value={i ? to : from}
                onChange={({ target }) => {
                  if (target.value && target.validity.valid)
                    setOwn(i ? { from, to: target.value } : { from: target.value, to })
                }}
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="sub">{exportDays({ from, to })}</p>
      )}
      <Segments label="Kind of file" values={['PDF', 'Excel']} value={format} select={setFormat} />
      {isPdf ? (
        <div className="choice">
          <span className="row-text">
            Every entry too
            <small>A few pages more, with each note</small>
          </span>
          <Switch on={entries} label="Every entry too" change={() => setEntries(!entries)} />
        </div>
      ) : (
        <p className="sub">
          Seven sheets, also with every entry. The amounts are numbers, so you can go on working with them.
        </p>
      )}
      <FormError>{message}</FormError>
      <button
        type="button"
        className="btn primary large"
        disabled={busy || !state || !canExport(state, { from, to })}
        onClick={make}
      >
        <Icon name="download" />
        {busy ? 'Making the file' : 'Make the file'}
      </button>
      {state && (
        <p className="sub" role="status">
          {exportsLeft(state, { from, to })}
        </p>
      )}
      {assist.state !== 'switched' && (
        <p className="note">
          <Icon name="spark" size={18} />
          <span>
            {assist.settings.on && assist.settings.cloud
              ? 'AI writes what stands out. It gets your totals and never your entries.'
              : 'With AI switched on under Assistant, the report explains more and has ideas for saving.'}
          </span>
        </p>
      )}
    </div>
  )
}

import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { entryCount } from '../../components/words.js'
import { fresh, label } from '../../domain/model.js'
import { isLedger, migrateLedger, readLocal } from '../../domain/storage.js'

const count = (ledger) => entryCount(ledger.rows.length)

/** The server takes no more than this. A backup of many years is far smaller. */
const largest = 40 * 1024 * 1024

// Reads a file saved here. Older files hold only the ledger itself.
async function readBackup(file) {
  // Opening a huge file by mistake would freeze the page.
  if (file.size > largest) throw Error('Too large')
  const content = JSON.parse(await file.text())
  const ledger = content?.ledger || content
  if (!isLedger(ledger)) throw Error('Not a ledger')
  return migrateLedger(ledger)
}

/** Before there were accounts, entries could be kept in the browser itself. They can move into the account. */
function inThisBrowser() {
  const { value } = readLocal('personal', null, isLedger)
  return value?.rows.length ? migrateLedger(value) : null
}

export function Backup() {
  const { db, today, started, restore, close } = useApp()
  const [found, setFound] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [older] = useState(inThisBrowser)

  function download() {
    const content = JSON.stringify({ app: 'MoneyManager', saved: today, ledger: db }, null, 2)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `moneymanager-${today}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function choose(event) {
    const [file] = event.target.files
    event.target.value = ''
    if (!file) return
    setMessage('')
    setFound(null)
    try {
      setFound({ ledger: await readBackup(file), from: 'This file' })
    } catch {
      setMessage('That file is not a MoneyManager backup. Nothing was changed.')
    }
  }
  async function replace() {
    setMessage('')
    setBusy(true)
    try {
      await restore(found.ledger, found.from ? undefined : 'Everything is erased. You start from nothing.')
      close(99)
    } catch (error) {
      setMessage(error.message)
      setBusy(false)
    }
  }
  /** An empty ledger is `from` nowhere. */
  function describe({ ledger, from }) {
    if (!from)
      return `This erases your ${count(db)}, bills, goals and plans from your account. Then you start from nothing.`
    const since = label(ledger.start, { day: 'numeric', month: 'short', year: 'numeric' })
    const after = started ? `It replaces the ${count(db)} here now.` : 'It becomes the start of your account.'
    return `${from} has ${count(ledger)} since ${since}. ${after}`
  }

  return (
    <div className="form">
      <p>The file holds every entry, bill and plan of your account. Keep it somewhere private.</p>
      {started && (
        <button type="button" className="btn primary large" onClick={download}>
          <Icon name="download" />
          Save a file ({count(db)})
        </button>
      )}
      <label className="btn large file-button">
        <Icon name="in" />
        Restore from a file
        <input type="file" accept="application/json,.json" disabled={busy} onChange={choose} />
      </label>
      {older && (
        <button
          type="button"
          className="btn large"
          disabled={busy}
          onClick={() => setFound({ ledger: older, from: 'What is only in this browser' })}
        >
          Bring in what is in this browser
        </button>
      )}
      {found && (
        <div className="warning-box restore">
          <span>{describe(found)}</span>
          <button type="button" className={started ? 'btn danger' : 'btn primary'} disabled={busy} onClick={replace}>
            {busy ? 'Working on it' : !found.from ? 'Erase everything' : started ? 'Replace' : 'Use it'}
          </button>
          {busy && found.from && <small>Every entry is checked first. A few years of them can take a minute.</small>}
        </div>
      )}
      <FormError>{message}</FormError>
      {started && !found && (
        <div className="start-other">
          <button
            type="button"
            className="text-button"
            onClick={() => setFound({ ledger: migrateLedger(fresh(today)) })}
          >
            Erase everything and start again
          </button>
        </div>
      )}
    </div>
  )
}

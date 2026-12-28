import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { label } from '../../domain/model.js'
import { isLedger, migrateLedger } from '../../domain/storage.js'

const count = (ledger) => (ledger.rows.length === 1 ? '1 entry' : ledger.rows.length + ' entries')

// Reads a file saved here. Older files hold only the ledger itself.
async function readBackup(file) {
  const content = JSON.parse(await file.text())
  const ledger = content?.ledger || content
  if (!isLedger(ledger)) throw Error('Not a ledger')
  return migrateLedger(ledger)
}

export function Backup() {
  const { db, today, online, save, close, error } = useApp()
  const [found, setFound] = useState(null)
  const [message, setMessage] = useState('')

  const [importId, setImportId] = useState(null)
  async function download() {
    let backup = { app: 'MoneyManager', saved: today, ledger: db }
    if (online) {
      try {
        backup = await online.download()
      } catch (e) {
        return setMessage(e.message)
      }
    }
    const content = JSON.stringify(backup, null, 2)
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
      const candidate = await readBackup(file)
      if (online) setImportId(await online.checkImport(candidate))
      setFound(candidate)
    } catch (error) {
      if (error.status) return setMessage(error.message)
      setMessage('That file is not a MoneyManager backup. Nothing was changed.')
    }
  }

  return (
    <div className="form">
      <p>The file holds every entry, bill and plan in this workspace. Keep it somewhere private.</p>
      <button type="button" className="btn primary large" onClick={download}>
        <Icon name="download" />
        Save a file ({count(db)})
      </button>
      <label className="btn large file-button">
        <Icon name="in" />
        Restore from a file
        <input type="file" accept="application/json,.json" onChange={choose} />
      </label>
      {found && (
        <div className="warning-box restore">
          <span>
            {`This file has ${count(found)} since ${label(found.start, { day: 'numeric', month: 'short', year: 'numeric' })}. It replaces the ${count(db)} here now.`}
          </span>
          <button
            type="button"
            className="btn danger"
            onClick={async () => await save(found, 'Restored from your file.', ['/imports/' + importId + '/commit', { confirmed: true }]) && close()}
          >
            Replace
          </button>
        </div>
      )}
      <FormError>{message || error}</FormError>
    </div>
  )
}

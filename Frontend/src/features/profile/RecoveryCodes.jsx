import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { codesLeft, codesText } from '../../domain/recoveryCodes.js'
import { CopyButton } from './CopyButton.jsx'

/** Ten codes for paper. The server only keeps a scrambled form of them, so this is the one time they show. */
export function RecoveryCodes() {
  const { accounts, today, close } = useApp()
  const { recoveryCodes, me } = accounts
  const [left, setLeft] = useState(null)
  const [codes, setCodes] = useState(null)
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => {
    let here = true
    recoveryCodes.left().then(
      (found) => here && setLeft(found),
      (error) => here && setMessage(error.message)
    )
    return () => void (here = false)
    // Once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const make = () => run(async () => setCodes(await recoveryCodes.make()))

  if (codes) {
    const text = codesText(codes, me.email, today)
    return (
      <div className="form">
        <p>Write them down or print the file now. They are shown only this once.</p>
        <ol className="paper-codes">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ol>
        <div className="buttons">
          <a
            className="btn primary"
            href={'data:text/plain;charset=utf-8,' + encodeURIComponent(text)}
            download="moneymanager-recovery-codes.txt"
          >
            <Icon name="download" size={19} />
            Save as a file
          </a>
          <CopyButton text={text} className="btn">
            Copy
          </CopyButton>
        </div>
        <p className="note">
          <Icon name="shield" size={18} />
          <span>Delete the file after printing it. Whoever has a code still needs your password.</span>
        </p>
        <button type="button" className="btn large" onClick={() => close()}>
          I have them on paper
        </button>
      </div>
    )
  }
  return (
    <div className="form">
      <p>
        When signing in asks for a code and no email comes, one of these opens your account. Each works once, and only
        together with your password.
      </p>
      <FormError>{message}</FormError>
      {left !== null && <strong role="status">{codesLeft(left)}</strong>}
      <button type="button" className="btn primary large" disabled={busy || left === null} onClick={make}>
        {busy ? 'Making them' : left ? 'Make ten new codes' : 'Make ten codes'}
      </button>
      {left > 0 && <p className="sub">The ones you have now stop working then.</p>}
    </div>
  )
}

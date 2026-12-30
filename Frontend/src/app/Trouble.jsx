import { Component, useState } from 'react'
import { BrandMark } from '../components/icons.jsx'
import { reporter } from './session.js'

/** A page of its own, for when the app cannot be shown. */
export function Trouble({ title, children, more }) {
  return (
    <main className="trouble">
      <BrandMark />
      <h1 className="title">{title}</h1>
      <p role="alert">{children}</p>
      <button type="button" className="btn large" autoFocus onClick={() => location.reload()}>
        Try again
      </button>
      {more}
    </main>
  )
}

const answers = { sending: 'Sending', sent: 'Sent. Thank you.', later: 'Not connected. It is sent the next time.' }
/** Whoever wants to can say what they did. That helps more than anything a program can say about itself. */
function TellMore() {
  const [note, setNote] = useState('')
  const [state, setState] = useState('')
  async function send(event) {
    event.preventDefault()
    if (!note.trim()) return
    setState('sending')
    setState((await reporter.explain(note)) ? 'sent' : 'later')
  }
  if (state) return <p role="status">{answers[state]}</p>
  return (
    <form onSubmit={send}>
      <label htmlFor="what-happened">What did you do just before? You can leave this out.</label>
      <textarea
        id="what-happened"
        rows={3}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <button type="submit" className="btn" disabled={!note.trim()}>
        Send
      </button>
      <small>
        {reporter.isAllowed()
          ? 'The person who runs MoneyManager hears what broke'
          : 'If you send this, the person who runs MoneyManager reads it'}
        , with your name and never with your money. Numbers are taken out.
      </small>
    </form>
  )
}

/**
 * Takes the place of an app that went wrong while it was drawn. Otherwise the page would be empty. It also helps a tab
 * that was open while a new version was put online, because the files of the old one are gone then.
 */
export class Safe extends Component {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch(error) {
    reporter.tell('crash', error)
  }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <Trouble title="Something went wrong" more={<TellMore />}>
        Your entries are safe. Try again to carry on.
      </Trouble>
    )
  }
}

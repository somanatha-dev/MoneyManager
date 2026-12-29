import { Component } from 'react'
import { BrandMark } from '../components/icons.jsx'

/** A page of its own, for when the app cannot be shown. */
export function Trouble({ title, children }) {
  return (
    <main className="trouble">
      <BrandMark />
      <h1 className="title">{title}</h1>
      <p role="alert">{children}</p>
      <button type="button" className="btn large" autoFocus onClick={() => location.reload()}>
        Try again
      </button>
    </main>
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
  render() {
    if (!this.state.broken) return this.props.children
    return <Trouble title="Something went wrong">Your entries are safe. Try again to carry on.</Trouble>
  }
}

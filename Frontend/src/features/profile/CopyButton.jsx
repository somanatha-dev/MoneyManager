import { useState } from 'react'
import { Icon } from '../../components/icons.jsx'

/** Copies `text` and says so. */
export function CopyButton({ text, children, className = 'btn small' }) {
  const [copied, setCopied] = useState(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      <Icon name={copied ? 'check' : 'copy'} size={19} />
      {copied ? 'Copied' : copied === false ? 'Copy it by hand' : children}
    </button>
  )
}

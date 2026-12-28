import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'

// Always in view, so sample figures are never mistaken for real ones.
export function Bar() {
  const { assist, changePrefs } = useApp()
  return (
    <div className="ai-bar">
      <button type="button" onClick={() => assist.panel('settings')} aria-label="AI preview settings">
        <i className="swatch" />
        AI preview <span>with sample data</span>
        <Icon name="down" size={15} />
      </button>
      {assist.active ? (
        <button type="button" onClick={() => changePrefs({ hidden: true })}>
          Hide ₹
        </button>
      ) : (
        <button type="button" onClick={() => changePrefs({ assistance: true })}>
          Turn assistance on
        </button>
      )}
      <button type="button" onClick={assist.exit}>
        Exit
      </button>
    </div>
  )
}

// Hiding amounts here also hides conversations, which can repeat them.
export function Masked({ show, exit }) {
  return (
    <main className="ai-mask">
      <span className="tile round">
        <Icon name="lock" size={24} />
      </span>
      <h1 className="headline">Preview hidden</h1>
      <p className="lede">Amounts, conversations and sample entries are covered.</p>
      <button type="button" className="btn primary large" onClick={show}>
        Show amounts
      </button>
      <button type="button" className="text-button" onClick={exit}>
        Leave preview
      </button>
    </main>
  )
}

import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { openLoans } from '../../domain/insights.js'

export function WelcomeBanner() {
  const { changePrefs, begin, hasLedger } = useApp()
  return (
    <div className="banner home-banner">
      <span>You’re looking at sample data.</span>
      <span>
        <button type="button" className="text-button" onClick={() => changePrefs({ exploring: true })}>
          Keep exploring
        </button>
        <button type="button" className="btn soft small" onClick={begin}>
          {hasLedger ? 'Open my money' : 'Use my own numbers'}
        </button>
      </span>
    </div>
  )
}

function Balance({ icon, tone, name, value, onClick }) {
  return (
    <button type="button" className="card" onClick={onClick}>
      <span className="between">
        <span className={'tile ' + tone}>
          <Icon name={icon} />
        </span>
        <Icon name="right" size={18} />
      </span>
      <span className="sub">{name}</span>
      <strong>{value}</strong>
    </button>
  )
}

export function Balances() {
  const { db, data, fmt, open } = useApp()
  const loans = openLoans(db)
  return (
    <div className="home-pair">
      <Balance icon="wallet" tone="accent" name="Cash balance" value={fmt(data.cash)} onClick={() => open('cash')} />
      {data.debt > 0 ? (
        <Balance
          icon="user"
          tone="bill"
          name={loans.length === 1 ? 'You owe ' + loans[0].note : 'You owe'}
          value={fmt(data.debt)}
          onClick={() => open('debt')}
        />
      ) : (
        <Balance
          icon="chart"
          tone="bill"
          name="Invested this month"
          value={fmt(data.invest)}
          onClick={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
        />
      )}
    </div>
  )
}

const keys = [
  ['N', 'Add'],
  ['/', 'Search'],
  ['H', 'Hide amounts'],
  ['T', 'Theme'],
]
export function HomeFoot() {
  const { open, assist, online } = useApp()
  return (
    <footer className="home-foot">
      <div className="keys">
        {keys.map(([key, text]) => (
          <span key={key}>
            <kbd>{key}</kbd>
            {text}
          </span>
        ))}
      </div>
      <span className="note">
        <Icon name="lock" size={15} />
        {assist ? 'Sample only. Clears when you reload.' : online ? 'Saved to your account.' : 'Saved on this device.'}
      </span>
      <button type="button" className="text-button" onClick={() => open('custom')}>
        <Icon name="sliders" size={18} />
        Change this page
      </button>
    </footer>
  )
}

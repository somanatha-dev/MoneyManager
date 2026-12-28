import { useApp } from '../app/context.js'
import { initials } from '../domain/people.js'
import { Avatar } from './cards.jsx'
import { IconButton } from './controls.jsx'
import { Icon } from './icons.jsx'

export function AskButton({ className = '' }) {
  const { ask } = useApp()
  if (!ask) return null
  return (
    <button type="button" className={'ask ' + className} aria-label="Ask" onClick={() => ask()}>
      <Icon name="spark" size={19} />
      <span>Ask</span>
    </button>
  )
}

// Actions that live in the rail on larger screens.
export function DockActions() {
  const { prefs, changePrefs, navigate, accounts } = useApp()
  return (
    <>
      <IconButton
        className="dock-only"
        icon={prefs.hidden ? 'eyeOff' : 'eye'}
        label={prefs.hidden ? 'Show amounts' : 'Hide amounts'}
        onClick={() => changePrefs({ hidden: !prefs.hidden })}
      />
      <button
        type="button"
        className="icon-button dock-only"
        aria-label="Your profile"
        onClick={() => navigate('Profile')}
      >
        <Avatar name={initials(accounts.me.name).charAt(0)} small />
      </button>
    </>
  )
}

export function PageHead({ title, back, children }) {
  const { navigate } = useApp()
  return (
    <header className="page-head">
      <span>
        {back && (
          <IconButton className="back" icon="left" label={'Back to ' + back} onClick={() => navigate(back)} />
        )}
        <h1 className="title">{title}</h1>
      </span>
      <div className="page-actions">
        {children}
        <DockActions />
      </div>
    </header>
  )
}

// The month being shown. It opens the month picker.
export function MonthButton({ className = 'text-button plain' }) {
  const { month, today, open } = useApp()
  const sameYear = month.slice(0, 4) === today.slice(0, 4)
  const name = new Date(month + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
  return (
    <button type="button" className={className} aria-label={name + ', change month'} onClick={() => open('month')}>
      {name}
      <Icon name="down" size={20} />
    </button>
  )
}

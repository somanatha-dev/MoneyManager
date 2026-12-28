import { AppContext, useApp } from './context.js'
import { Dialogs } from './dialogs.jsx'
import { Avatar } from '../components/cards.jsx'
import { IconButton } from '../components/controls.jsx'
import { FormError } from '../components/fields.jsx'
import { BrandMark, Icon } from '../components/icons.jsx'
import { initials } from '../domain/people.js'
import { Activity } from '../features/activity/Activity.jsx'
import { Bills } from '../features/bills/Bills.jsx'
import { Home } from '../features/home/Home.jsx'
import { Plan } from '../features/plan/Plan.jsx'
import { People } from '../features/profile/People.jsx'
import { Profile } from '../features/profile/Profile.jsx'
import { SignedOut } from '../features/profile/SignedOut.jsx'
import { Reports } from '../features/reports/Reports.jsx'

const screens = { Home, Activity, Plan, Reports, Bills, Profile, People }
const tabs = [
  ['Home', 'home'],
  ['Activity', 'activity'],
  ['Plan', 'wallet'],
  ['Reports', 'bars'],
]

function useActiveTab() {
  const { page, assist } = useApp()
  if (assist?.chat) return -1
  return tabs.findIndex(([name]) => name === (page === 'Bills' ? 'Plan' : page))
}

function NavLinks() {
  const { navigate } = useApp()
  const active = useActiveTab()
  return tabs.map(([name, icon], index) => (
    <button
      key={name}
      type="button"
      className="nav-link"
      aria-current={index === active ? 'page' : undefined}
      onClick={() => navigate(name)}
    >
      <Icon name={icon} size={22} weight={index === active ? 2.1 : 1.75} />
      {name}
    </button>
  ))
}

function AddButton() {
  const { add } = useApp()
  return (
    <button type="button" className="add-button" aria-label="Add an entry" title="Add" onClick={() => add()}>
      <Icon name="plus" size={28} weight={2.2} />
    </button>
  )
}

function Rail() {
  const { page, navigate, prefs, changePrefs, toggleTheme, accounts } = useApp()
  const dark = prefs.theme === 'dark'
  return (
    <nav className="rail" aria-label="Main">
      <div>
        <button className="brand" type="button" aria-label="MoneyManager home" onClick={() => navigate('Home')}>
          <BrandMark />
        </button>
        <AddButton />
        <NavLinks />
      </div>
      <div>
        <IconButton
          icon={prefs.hidden ? 'eyeOff' : 'eye'}
          label={prefs.hidden ? 'Show amounts' : 'Hide amounts'}
          onClick={() => changePrefs({ hidden: !prefs.hidden })}
        />
        <IconButton
          icon={dark ? 'sun' : 'moon'}
          label={dark ? 'Use light theme' : 'Use dark theme'}
          onClick={toggleTheme}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Your profile"
          title="Your profile"
          aria-current={page === 'Profile' ? 'page' : undefined}
          onClick={() => navigate('Profile')}
        >
          <Avatar name={initials(accounts.me.name).charAt(0)} small />
        </button>
      </div>
    </nav>
  )
}

function Dock() {
  const active = useActiveTab()
  return (
    <nav className="dock" aria-label="Main">
      <div className="dock-inner">
        <div className="dock-links" data-tab={active < 0 ? undefined : active} style={{ '--tab': Math.max(0, active) }}>
          <NavLinks />
        </div>
        <AddButton />
      </div>
    </nav>
  )
}

function Toast() {
  const { toast, setToast, save, prefs } = useApp()
  const undo = toast.previous ? () => save(toast.previous, 'Change undone.', false) : toast.undo
  return (
    <div className="toast" role="status" key={toast.message}>
      <span className="tile good round">
        <Icon name="check" size={18} weight={2.4} />
      </span>
      <span>{prefs.hidden ? toast.message.replace(/₹[\d,.]+/g, '••••') : toast.message}</span>
      {undo ? (
        <button type="button" className="btn small outline" onClick={undo}>
          Undo
        </button>
      ) : (
        <IconButton icon="close" label="Dismiss message" onClick={() => setToast(null)} />
      )}
    </div>
  )
}

export function Shell({ context, stack, workspace, warning }) {
  const { page, prefs, assist, accounts, toast } = context
  const Screen = screens[page]
  const dialogOpen = stack.length > 0
  if (accounts.signedOut)
    return (
      <AppContext.Provider value={context}>
        <SignedOut />
      </AppContext.Provider>
    )
  return (
    <AppContext.Provider value={context}>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          // The address already names the current page, so move focus without changing it.
          event.preventDefault()
          document.getElementById('main').focus()
        }}
      >
        Skip to content
      </a>
      {assist?.bar}
      <div className="app" data-page={assist?.chat ? 'Ask' : page}>
        <Rail />
        <main className={'main ' + page.toLowerCase()} id="main" tabIndex={-1} data-private={prefs.hidden}>
          {assist?.conversation}
          {!dialogOpen && warning && (
            <div className="wide home-banner">
              <FormError>{warning}</FormError>
            </div>
          )}
          {!assist?.chat && (
            <div className={'page page-' + page.toLowerCase()} key={workspace + page}>
              <Screen />
            </div>
          )}
        </main>
        <Dock />
      </div>
      <Dialogs stack={stack} />
      {!dialogOpen && toast && <Toast />}
    </AppContext.Provider>
  )
}

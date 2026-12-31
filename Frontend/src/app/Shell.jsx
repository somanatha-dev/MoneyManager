import { Activity as Keep, memo, startTransition, useEffect, useState } from 'react'
import { AppContext, ChatContext, useApp } from './context.js'
import { Dialogs } from './dialogs.jsx'
import { Avatar } from '../components/cards.jsx'
import { IconButton } from '../components/controls.jsx'
import { FormError } from '../components/fields.jsx'
import { BrandMark, Icon } from '../components/icons.jsx'
import { initials, isAdmin } from '../domain/people.js'
import { Activity } from '../features/activity/Activity.jsx'
import { prepareChat } from '../features/assistant/load.js'
import { LazyChat } from '../features/assistant/parts.jsx'
import { Bills } from '../features/bills/Bills.jsx'
import { Home } from '../features/home/Home.jsx'
import { Plan } from '../features/plan/Plan.jsx'
import { AddressCard } from '../features/profile/NewAddress.jsx'
import { People } from '../features/profile/People.jsx'
import { Profile } from '../features/profile/Profile.jsx'
import { Reports } from '../features/reports/Reports.jsx'

const screens = { Home, Activity, Plan, Reports, Bills, Profile, People }
const tabs = [
  ['Home', 'home'],
  ['Activity', 'activity'],
  ['Plan', 'wallet'],
  ['Reports', 'bars'],
]

const tabOf = (page) => tabs.findIndex(([name]) => name === (page === 'Bills' ? 'Plan' : page))

function NavLinks({ page }) {
  const { navigate } = useApp()
  const active = tabOf(page)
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

function Rail({ page }) {
  const { navigate, prefs, changePrefs, toggleTheme, accounts } = useApp()
  const dark = prefs.theme === 'dark'
  return (
    <nav className="rail" aria-label="Main">
      <div>
        <button className="brand" type="button" aria-label="MoneyManager home" onClick={() => navigate('Home')}>
          <BrandMark />
        </button>
        <AddButton />
        <NavLinks page={page} />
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

function Dock({ page }) {
  const active = tabOf(page)
  return (
    <nav className="dock" aria-label="Main">
      <div className="dock-inner">
        <div className="dock-links" data-tab={active < 0 ? undefined : active} style={{ '--tab': Math.max(0, active) }}>
          <NavLinks page={page} />
        </div>
        <AddButton />
      </div>
    </nav>
  )
}

function Toast({ toast }) {
  const { setToast, prefs } = useApp()
  const { message, undo, problem } = toast
  return (
    <div className="toast" role="status" key={message}>
      <span className={problem ? 'tile warn round' : 'tile good round'}>
        <Icon name={problem ? 'info' : 'check'} size={18} weight={2.4} />
      </span>
      <span>{prefs.hidden ? message.replace(/₹[\d,.]+/g, '••••') : message}</span>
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

/** One page. It is drawn again when the ledger changes, but not when another page opens. */
const Page = memo(function Page({ name, seen }) {
  const { date } = useApp()
  const Screen = screens[name]
  return (
    <div className={'page page-' + name.toLowerCase()} data-seen={seen}>
      {/* Reports open on the day or month that is chosen on the other pages. */}
      <Screen key={name === 'Reports' ? date : undefined} />
    </div>
  )
})

const waiting = window.requestIdleCallback || ((work) => setTimeout(work, 200))
/**
 * All pages. The open one is drawn first. The others follow while nothing else is going on, and stay ready
 * out of sight, so that going to one only has to show it.
 */
function Pages({ page, seen }) {
  const { accounts } = useApp()
  const [ready, prepare] = useState(false)
  useEffect(() => {
    waiting(() => {
      startTransition(() => prepare(true))
      prepareChat()
    })
  }, [])
  return Object.keys(screens).map((name) => {
    const open = name === page
    const wanted = ready && (name !== 'People' || isAdmin(accounts.me))
    return (
      (open || wanted || seen.includes(name)) && (
        <Keep key={name} mode={open ? 'visible' : 'hidden'}>
          <Page name={name} seen={seen.includes(name) || undefined} />
        </Keep>
      )
    )
  })
}

export function Shell({ context, chat, page, seen, stack, toast, warning, notice }) {
  const dialogOpen = stack.length > 0
  return (
    <AppContext.Provider value={context}>
      <ChatContext.Provider value={chat}>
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
        <div className="app" data-page={page}>
          <Rail page={page} />
          <main
            className={page === 'Ask' ? 'main' : 'main ' + page.toLowerCase()}
            id="main"
            tabIndex={-1}
            data-private={context.prefs.hidden}
          >
            {page === 'Ask' && <LazyChat />}
            {!dialogOpen && warning && (
              <div className="wide home-banner">
                <FormError>{warning}</FormError>
              </div>
            )}
            {notice && (
              <p className="wide banner home-banner" role="status">
                {notice}
              </p>
            )}
            {/* Without a connection nobody can answer, and then the message about that has this place. */}
            {page === 'Home' && !warning && !notice && <AddressCard />}
            <Pages page={page} seen={seen} />
          </main>
          <Dock page={page} />
        </div>
        <Dialogs stack={stack} />
        {!dialogOpen && toast && <Toast toast={toast} />}
      </ChatContext.Provider>
    </AppContext.Provider>
  )
}

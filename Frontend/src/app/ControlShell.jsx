import { AppContext, useApp } from './context.js'
import { Dialogs } from './dialogs.jsx'
import { NavLink, SkipLink, Toast } from './parts.jsx'
import { IconButton } from '../components/controls.jsx'
import { FormError } from '../components/fields.jsx'
import { Icon } from '../components/icons.jsx'
import { controlName, controlPages } from '../domain/control.js'
import { Controls } from '../features/control/Controls.jsx'
import { Health } from '../features/control/Health.jsx'
import { Overview } from '../features/control/Overview.jsx'
import { You } from '../features/control/You.jsx'
import { People } from '../features/profile/People.jsx'

const screens = { Overview, People, Controls, Health, You }

function NavLinks({ page }) {
  const { navigate } = useApp()
  return controlPages.map(([name, icon]) => (
    <NavLink key={name} name={name} icon={icon} on={name === page} onClick={() => navigate(name)} />
  ))
}

function Rail({ page }) {
  const { prefs, toggleTheme, accounts } = useApp()
  const dark = prefs.theme === 'dark'
  return (
    <nav className="rail" aria-label="Main">
      <div>
        <span className="control-mark" title={controlName}>
          <Icon name="shield" size={26} />
        </span>
        <NavLinks page={page} />
      </div>
      <div>
        <IconButton
          icon={dark ? 'sun' : 'moon'}
          label={dark ? 'Use light theme' : 'Use dark theme'}
          onClick={toggleTheme}
        />
        <IconButton icon="signout" label="Sign out" onClick={accounts.signOut} />
      </div>
    </nav>
  )
}

function Dock({ page }) {
  const active = controlPages.findIndex(([name]) => name === page)
  return (
    <nav className="dock" aria-label="Main">
      <div className="dock-inner">
        <div className="dock-links" data-tab={active} style={{ '--tab': active, '--tabs': controlPages.length }}>
          <NavLinks page={page} />
        </div>
      </div>
    </nav>
  )
}

/** Around the pages of the super admin page. It has colours of its own, so that nobody mixes it up with their money. */
export function ControlShell({ context, page, stack, toast, offline, warning }) {
  const dialogOpen = stack.length > 0
  const Screen = screens[page]
  return (
    <AppContext.Provider value={context}>
      <SkipLink />
      <div className="app" data-page={page}>
        <Rail page={page} />
        <main className={'main control ' + page.toLowerCase()} id="main" tabIndex={-1}>
          <div className="page" key={page}>
            <Screen />
          </div>
          {!dialogOpen && warning && (
            <div className="wide control-notice">
              <FormError>{warning}</FormError>
            </div>
          )}
          {offline && (
            <p className="wide banner control-notice" role="status">
              Not connected. This is how it was a moment ago.
            </p>
          )}
        </main>
        <Dock page={page} />
      </div>
      <Dialogs stack={stack} />
      {!dialogOpen && toast && <Toast toast={toast} />}
    </AppContext.Provider>
  )
}

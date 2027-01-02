// What both sides of the app have around their pages: the one with money, and the super admin page.
import { useApp } from './context.js'
import { IconButton } from '../components/controls.jsx'
import { Icon } from '../components/icons.jsx'

export function SkipLink() {
  return (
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
  )
}

export function NavLink({ name, icon, on, onClick }) {
  return (
    <button type="button" className="nav-link" aria-current={on ? 'page' : undefined} onClick={onClick}>
      <Icon name={icon} size={22} weight={on ? 2.1 : 1.75} />
      {name}
    </button>
  )
}

export function Toast({ toast }) {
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

import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { controlNote } from '../../domain/control.js'
import { Accounts } from '../accounts/Accounts.jsx'
import { Account, Contact } from '../profile/Profile.jsx'
import { ControlHead } from './ControlHead.jsx'

/** The account itself: how to sign in, and how to get back in. */
export function You() {
  const { me } = useApp().accounts
  return (
    <>
      <ControlHead title="You">{me.name}</ControlHead>
      <div className="page-column control-you">
        <Accounts />
        <Contact />
        <p className="privacy-note">
          <Icon name="wallet" size={21} />
          <span>{controlNote}</span>
        </p>
      </div>
      <Account />
    </>
  )
}

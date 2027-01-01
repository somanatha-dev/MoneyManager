import { controlNote } from '@/domain/control.js'
import { Accounts } from '@/features/accounts/Accounts'
import { Promised } from '@/features/profile/PersonRow'
import { Account, Contact, ThisApp, ThisPhone } from '@/features/profile/Profile'
import { useApp } from '@/state/app'
import { ControlPage } from './ControlPage'

/** The account itself: how to sign in, and how to get back in. */
export function You() {
  const { me } = useApp().accounts
  return (
    <ControlPage
      title="You"
      text={me.name}
      parts={[
        { key: 'accounts', node: <Accounts /> },
        { key: 'contact', node: <Contact /> },
        { key: 'note', node: <Promised icon="wallet">{controlNote}</Promised> },
        { key: 'account', side: 'right', node: <Account /> },
        { key: 'phone', side: 'right', node: <ThisPhone /> },
        { key: 'app', side: 'right', node: <ThisApp /> },
      ]}
    />
  )
}

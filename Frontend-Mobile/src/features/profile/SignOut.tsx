import { Button, Buttons } from '@/components/buttons'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useApp } from '@/state/app'
import { useSeveral } from '@/state/useSeveral'

/** Asks first, because the button sits right beside others that are pressed often. */
export function SignOut() {
  const { signOut, close, accounts, unsent } = useApp()
  const { list } = useSeveral()
  const others = list.length > 1 ? ' The other accounts on this phone stay.' : ''
  const text = unsent
    ? `${unsent === 1 ? 'One change has' : unsent + ' changes have'} not been sent yet. Sign out now and ${unsent === 1 ? 'it is' : 'they are'} lost. Get online first to keep ${unsent === 1 ? 'it' : 'them'}.`
    : `You are signed in as ${accounts.me.email}. Everything is safe in your account, ready for when you come back.${others}`
  return (
    <Sheet
      title="Sign out?"
      footer={
        <Buttons>
          <Button size="large" grow onPress={() => close()}>
            Stay
          </Button>
          <Button size="large" grow tone={unsent ? 'danger' : 'primary'} onPress={signOut}>
            Sign out
          </Button>
        </Buttons>
      }
    >
      <Text color="muted">{text}</Text>
    </Sheet>
  )
}

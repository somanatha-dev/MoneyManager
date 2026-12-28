import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button, Buttons } from '@/components/buttons'
import { Avatar } from '@/components/cards'
import { Segments } from '@/components/controls'
import { Field, Form, Input, Message } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName, initials, roleNotes, roles, validEmail } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { pop } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import type { Person } from '@/types'
import { CopyButton } from './CopyButton'

function Ready({ person, link }: { person: Person; link: string }) {
  const { close } = useApp()
  const c = useColors()
  const name = firstName(person.name)
  return (
    <Sheet
      title="Account ready"
      footer={
        <Buttons>
          <CopyButton grow tone="primary" size="large" text={link}>
            Copy link
          </CopyButton>
          <Button grow size="large" onPress={() => close()}>
            Done
          </Button>
        </Buttons>
      }
    >
      <View style={styles.ready}>
        <Animated.View entering={pop}>
          <Avatar name={initials(person.name)} tint={person.tint} size={84} />
          <View style={[styles.tick, { backgroundColor: c.good, borderColor: c.sheet }]}>
            <Icon name="check" size={18} weight={2.8} color={c.sheet} />
          </View>
        </Animated.View>
        <Text kind="headline" center style={{ marginTop: 14 }}>
          {name}’s account is ready
        </Text>
        <Text color="muted" center style={styles.text}>
          Send this link. {name} picks a password and starts.
        </Text>
        <View style={[styles.link, { backgroundColor: c.raised }]}>
          <Icon name="link" />
          <Text selectable numberOfLines={1} ellipsizeMode="middle" style={styles.linkText}>
            {link}
          </Text>
        </View>
      </View>
    </Sheet>
  )
}

export function CreateAccount() {
  const { accounts } = useApp()
  const [draft, setDraft] = useState<Pick<Person, 'name' | 'email' | 'role'>>({ name: '', email: '', role: roles[0] })
  const { busy, message, setMessage, run } = useTask()
  const [created, setCreated] = useState<{ person: Person; link: string } | null>(null)
  const change = (patch: Partial<typeof draft>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  function submit() {
    if (!draft.name.trim()) return setMessage('Enter their name.')
    if (!validEmail(draft.email)) return setMessage('Enter an email like name@example.com.')
    if (accounts.people.some((person) => person.email.toLowerCase() === draft.email.trim().toLowerCase()))
      return setMessage('Someone already uses that email.')
    run(async () => setCreated(await accounts.create(draft)))
  }
  if (created) return <Ready {...created} />
  return (
    <Sheet
      title="Create account"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Creating' : 'Create account'}
          </Button>
        </>
      }
    >
      <Form>
        <Field label="Name">
          <Input
            label="Name"
            autoFocus
            value={draft.name}
            maxLength={60}
            autoCapitalize="words"
            autoComplete="off"
            returnKeyType="done"
            change={(name) => change({ name })}
          />
        </Field>
        <Field label="Email">
          <Input
            label="Email"
            value={draft.email}
            maxLength={120}
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            returnKeyType="done"
            change={(email) => change({ email })}
          />
        </Field>
        <Segments label="Role" values={roles} value={draft.role} select={(role) => change({ role })} />
        <Text color="muted">{roleNotes[draft.role]}</Text>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  ready: { alignItems: 'center' },
  tick: {
    position: 'absolute',
    right: -8,
    bottom: -6,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { marginTop: 8, marginBottom: 16 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 18,
    borderRadius: 27,
  },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.medium },
})

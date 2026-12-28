import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, IconButton } from '@/components/buttons'
import { Avatar, Empty, RowItem, Tile } from '@/components/cards'
import { Segments, Switch } from '@/components/controls'
import { Form, Message } from '@/components/fields'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName, initials, personStatus, roles } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import type { Person } from '@/types'
import { CopyButton } from './CopyButton'
import { useAccess } from './useAccess'

function PersonHead({ person }: { person: Person }) {
  const { back, dismiss } = useSlot()
  return (
    <View style={styles.head}>
      <Avatar name={initials(person.name)} tint={person.tint} off={!person.on} size={50} />
      <View style={{ flex: 1 }}>
        <Text kind="heading" accessibilityRole="header">
          {person.name}
        </Text>
        <Text kind="sub" numberOfLines={1}>
          {person.on ? personStatus(person) : person.email}
        </Text>
      </View>
      <IconButton filled icon={back ? 'left' : 'close'} label={back ? 'Back' : 'Close'} onPress={dismiss} />
    </View>
  )
}

export function PersonSheet({ id }: { id: string }) {
  const { accounts } = useApp()
  const toggle = useAccess()
  const { busy, message, setMessage, run } = useTask()
  const [sent, setSent] = useState(false)
  const person = accounts.people.find((item) => item.id === id)
  if (!person)
    return (
      <Sheet title="Person">
        <Empty icon="user">This account is gone.</Empty>
      </Sheet>
    )
  const name = firstName(person.name)
  return (
    <Sheet title={person.name} header={<PersonHead person={person} />}>
      <Form>
        <View>
          <RowItem
            first
            lead={<Tile icon="lock" />}
            title="Can sign in"
            text={person.on ? 'On' : `Off. Nothing ${name} saved is lost`}
            end={<Switch on={person.on} label={name + ' can sign in'} change={() => toggle(person)} />}
          />
          <RowItem
            lead={<Tile icon="link" />}
            title="New sign-in link"
            text={person.invited ? `${name} has not joined yet` : `If ${name} forgets the password`}
            end={
              // Until they have a password, an admin may pass the link on. After that it only goes to their own inbox.
              accounts.real && !person.invited ? (
                <Button
                  size="small"
                  disabled={busy || sent}
                  onPress={() => run(() => accounts.recover(person).then(() => setSent(true)))}
                >
                  {sent ? 'Sent' : busy ? 'Sending' : 'Send'}
                </Button>
              ) : (
                <CopyButton size="small" text={() => accounts.link(person)} fail={setMessage}>
                  Copy
                </CopyButton>
              )
            }
          />
        </View>
        <Message>{message}</Message>
        <Segments
          label="Role"
          values={roles}
          value={person.role}
          select={(role) => run(() => accounts.setRole(person, role))}
        />
        <Text color="muted">An admin can also create accounts. Neither can see another person’s money.</Text>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 74,
    paddingTop: 20,
    paddingBottom: 6,
    paddingLeft: 20,
    paddingRight: 16,
  },
})

import { StyleSheet, View } from 'react-native'
import { Button, IconButton, TextButton } from '@/components/buttons'
import { Avatar, Empty, Note, RowItem, Tile } from '@/components/cards'
import { Segments, Switch } from '@/components/controls'
import { Form, Message } from '@/components/fields'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { label } from '@/domain/model.js'
import { can, firstName, initials, personHint, personStatus, roleNotes, rolesFor, showMobile } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Person } from '@/types'
import { useAccess } from './useAccess'
import { Waiting } from './Waiting'

function PersonHead({ person }: { person: Person }) {
  const { back, dismiss } = useSlot()
  return (
    <View style={styles.head}>
      <Avatar name={initials(person.name)} tint={person.tint} off={!person.on || !!person.erasedOn} size={50} />
      <View style={{ flex: 1 }}>
        <Text kind="heading" accessibilityRole="header">
          {person.name}
        </Text>
        <Text kind="sub" numberOfLines={1}>
          {person.on && !person.invited ? personStatus(person) : person.email}
        </Text>
      </View>
      <IconButton filled icon={back ? 'left' : 'close'} label={back ? 'Back' : 'Close'} onPress={dismiss} />
    </View>
  )
}

/** Closed, but everything is still there for a while. */
function Deleted({ person }: { person: Person }) {
  const { accounts, open, close, setToast } = useApp()
  const { busy, message, run } = useTask()
  const name = firstName(person.name)
  return (
    <Form>
      <Text color="muted">
        {name}’s account is deleted. Everything in it is kept until{' '}
        {label(person.erasedOn!, { day: 'numeric', month: 'long' })}, and then erased for good.
      </Text>
      <Message>{message}</Message>
      <Button
        tone="primary"
        size="large"
        icon="repeat"
        disabled={busy}
        onPress={() =>
          run(async () => {
            await accounts.bringBack(person)
            setToast({ message: name + '’s account is back.' })
            close()
          })
        }
      >
        Restore account
      </Button>
      <Button tone="danger" size="large" onPress={() => open('removePerson', { id: person.id })}>
        Erase it now
      </Button>
    </Form>
  )
}

function Controls({ person }: { person: Person }) {
  const { accounts, open, setToast } = useApp()
  const { me } = accounts
  const { danger } = useColors()
  const toggle = useAccess()
  const { busy, message, run } = useTask()
  const { id } = person
  const name = firstName(person.name)
  const { moving } = person
  const hint = moving ? '' : personHint(person)
  return (
    <Form>
      {moving && <Waiting person={{ ...person, moving }} />}
      {!!hint && <Note icon="info">{hint}</Note>}
      <View>
        <RowItem
          first
          lead={<Tile icon="lock" />}
          title="Can sign in"
          text={person.on ? 'On' : `Off. Nothing ${name} saved is lost`}
          end={<Switch on={person.on} label={name + ' can sign in'} change={() => toggle(person)} />}
        />
        <RowItem
          lead={<Tile icon="edit" />}
          title="Details"
          text={showMobile(person.phone) || 'No mobile number yet'}
          arrow
          onPress={() => open('personDetails', { id })}
        />
        <RowItem
          lead={<Tile icon="key" />}
          title={person.invited ? 'New password' : 'Forgotten password'}
          text={person.invited ? 'If the first one got lost' : `Only ${name} can choose a new one`}
          arrow
          onPress={() => open('personPassword', { id })}
        />
        {!person.invited && (
          <RowItem
            lead={<Tile icon="signout" />}
            title="Sign out everywhere"
            text="If a phone is lost or shared"
            end={
              <Button
                size="small"
                disabled={busy}
                onPress={() =>
                  run(async () => {
                    await accounts.signOutEverywhere(person)
                    setToast({ message: `${name} is signed out on every device.` })
                  })
                }
              >
                Sign out
              </Button>
            }
          />
        )}
        <RowItem
          lead={<Tile icon="clock" />}
          title="Changes"
          text="What admins did with this account"
          arrow
          onPress={() => open('history', { id })}
        />
      </View>
      {can(me, person, 'role') && (
        <>
          <Segments
            label="Role"
            values={rolesFor(me)}
            value={person.role}
            select={(role) => role !== person.role && run(() => accounts.setRole(person, role))}
          />
          <Text color="muted">{roleNotes[person.role]}</Text>
        </>
      )}
      <Message>{message}</Message>
      {can(me, person, 'remove') && (
        <TextButton icon="trash" color={danger} style={styles.remove} onPress={() => open('removePerson', { id })}>
          Delete account
        </TextButton>
      )}
    </Form>
  )
}

export function PersonSheet({ id }: { id: string }) {
  const { accounts } = useApp()
  const person = accounts.people.find((item) => item.id === id)
  if (!person)
    return (
      <Sheet title="Person">
        <Empty icon="user">This account is gone.</Empty>
      </Sheet>
    )
  return (
    <Sheet title={person.name} header={<PersonHead person={person} />}>
      {person.erasedOn ? <Deleted person={person} /> : <Controls person={person} />}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  remove: { alignSelf: 'center' },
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

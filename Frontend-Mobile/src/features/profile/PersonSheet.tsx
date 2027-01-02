import { StyleSheet, View } from 'react-native'
import { Button, IconButton, TextButton } from '@/components/buttons'
import { Avatar, Empty, Note, RowItem, Tile } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { label } from '@/domain/model.js'
import { lastUse } from '@/domain/overview.js'
import { firstName, initials, personHint, personStatus, showMobile } from '@/domain/people.js'
import { rulesText } from '@/domain/rules.js'
import { useRules } from '@/features/control/useRules'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Person } from '@/types'
import { Stopped } from './Stopped'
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
  const { accounts, open, setToast, today } = useApp()
  const { danger } = useColors()
  const { busy, message, run } = useTask()
  const { id } = person
  const name = firstName(person.name)
  const { moving, stopped } = person
  const { own } = useRules(id)
  const hint = moving ? '' : personHint(person)
  const use = lastUse(person, today)
  return (
    <Form>
      {stopped && <Stopped person={{ ...person, stopped }} />}
      {moving && <Waiting person={{ ...person, moving }} />}
      {!!hint && <Note icon="info">{hint}</Note>}
      <View>
        {use && <RowItem first lead={<Tile icon="activity" />} title={use.title} text={use.text} />}
        <RowItem
          first={!use}
          lead={<Tile icon="sliders" />}
          title="Limits and switches"
          text={rulesText(own[id], today) || 'The same as everyone'}
          arrow
          onPress={() => open('personRules', { id })}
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
        {!stopped && (
          <RowItem
            lead={<Tile icon="pause" />}
            title="Suspend or lock"
            text="When rules are broken, or a phone is stolen"
            arrow
            onPress={() => open('stopPerson', { id })}
          />
        )}
        <RowItem
          lead={<Tile icon="clock" />}
          title="Changes"
          text="What was done with this account"
          arrow
          onPress={() => open('history', { id })}
        />
      </View>
      <Message>{message}</Message>
      <TextButton icon="trash" color={danger} style={styles.remove} onPress={() => open('removePerson', { id })}>
        Delete account
      </TextButton>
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

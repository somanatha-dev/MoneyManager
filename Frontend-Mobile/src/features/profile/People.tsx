import { Redirect } from 'expo-router'
import { useState, type ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Avatar, Between, Card, Empty, RowItem, Standout } from '@/components/cards'
import { FindField } from '@/components/fields'
import { Columns, Page, PageHead } from '@/components/Page'
import { Text } from '@/components/Text'
import { label } from '@/domain/model.js'
import { accessText, initials, isSuper } from '@/domain/people.js'
import { ControlPage } from '@/features/control/ControlPage'
import { UpdateCard } from '@/features/home/UpdateCard'
import { useApp } from '@/state/app'
import { useRelease } from '@/state/release'
import { display } from '@/theme/type'
import type { Person } from '@/types'
import { Faces, PersonRow, PrivacyNote } from './PersonRow'

function Summary() {
  const { accounts, control, open } = useApp()
  const people = accounts.people.filter((person) => !person.erasedOn)
  return (
    <Standout ground={control ? 'paper' : 'flip'}>
      <Between>
        <View>
          <Text kind="sub">Can sign in</Text>
          <Text style={display(44, -0.045, 1.2)}>
            {people.filter((person) => person.on).length}
            <Text color="muted" style={display(22, -0.02)}>
              {' of ' + people.length}
            </Text>
          </Text>
        </View>
        <Faces people={people} />
      </Between>
      <View style={styles.note}>
        <PrivacyNote />
      </View>
      <View style={styles.buttons}>
        <Button style={styles.button} tone="primary" size="large" icon="userPlus" onPress={() => open('invite')}>
          Create account
        </Button>
        <Button style={styles.button} size="large" icon="clock" onPress={() => open('history')}>
          Changes
        </Button>
      </View>
    </Standout>
  )
}

/** Someone whose account was deleted, until it is erased. */
function DeletedRow({ person, first }: { person: Person; first?: boolean }) {
  const { open } = useApp()
  return (
    <RowItem
      first={first}
      arrow
      style={{ minHeight: 72 }}
      lead={<Avatar name={initials(person.name)} tint={person.tint} off />}
      title={person.name}
      text={'Erased on ' + label(person.erasedOn!, { day: 'numeric', month: 'long' })}
      onPress={() => open('person', { id: person.id })}
    />
  )
}

function Group({ title, people }: { title: string; people: Person[] }) {
  return (
    <Card style={{ paddingBottom: 8 }}>
      <View style={styles.title}>
        <Text kind="heading" accessibilityRole="header">
          {title}
        </Text>
        <Text kind="sub">{String(people.length)}</Text>
      </View>
      {people.map((person, i) => {
        const Row = person.erasedOn ? DeletedRow : PersonRow
        return <Row key={person.id} person={person} first={!i} />
      })}
    </Card>
  )
}

function PeopleList() {
  const { people } = useApp().accounts
  const [query, setQuery] = useState('')
  const found = people.filter((person) =>
    `${person.name} ${person.email} ${person.phone}`.toLowerCase().includes(query.trim().toLowerCase())
  )
  const groups: [string, Person[]][] = [
    ['Accounts', found.filter((person) => !person.erasedOn)],
    ['Deleted', found.filter((person) => person.erasedOn)],
  ]
  return (
    <View style={{ gap: 12 }}>
      {people.length > 6 && <FindField label="Find a person" value={query} change={setQuery} />}
      {groups.map(([title, members]) => members.length > 0 && <Group key={title} title={title} people={members} />)}
      {!found.length && (
        <Card>
          <Empty icon="user">{people.length ? 'No one by that name.' : 'No accounts yet.'}</Empty>
        </Card>
      )}
    </View>
  )
}

/** The first page of the super admin page. For a super admin from before version 3 it opens over their Profile. */
export function People() {
  const { accounts, control } = useApp()
  const { newer } = useRelease()
  const parts: ComponentProps<typeof Columns>['parts'] = [
    { key: 'summary', node: <Summary /> },
    { key: 'list', side: 'right', node: <PeopleList /> },
  ]
  if (control)
    return (
      <ControlPage
        title="People"
        text={accessText(accounts.people.filter((person) => !person.erasedOn))}
        parts={[newer && { key: 'update', side: 'both', node: <UpdateCard release={newer} /> }, ...parts]}
      />
    )
  // Whoever is not the super admin, or not any more, has nothing to do here.
  if (!accounts.signedOut && !isSuper(accounts.me)) return <Redirect href="/profile" />
  return (
    <Page bare head={<PageHead plain title="People" back="Profile" />}>
      <Columns parts={parts} />
    </Page>
  )
}

const styles = StyleSheet.create({
  note: { marginVertical: 16 },
  // One below the other where both do not fit.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1, paddingHorizontal: 14 },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
})

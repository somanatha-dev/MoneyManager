import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Between, Card, Empty, Standout } from '@/components/cards'
import { FindField } from '@/components/fields'
import { Columns, Page, PageHead } from '@/components/Page'
import { Text } from '@/components/Text'
import { useApp } from '@/state/app'
import { display } from '@/theme/type'
import { Faces, PersonRow, PrivacyNote } from './PersonRow'

function Summary() {
  const { accounts, open } = useApp()
  const { people } = accounts
  return (
    <Standout>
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
      <Button tone="primary" size="large" icon="userPlus" onPress={() => open('invite')}>
        Create account
      </Button>
    </Standout>
  )
}

function PeopleList() {
  const { people } = useApp().accounts
  const [query, setQuery] = useState('')
  const shown = people.filter((person) =>
    `${person.name} ${person.email}`.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <Card style={{ paddingVertical: 10 }}>
      {people.length > 6 && <FindField label="Find a person" value={query} change={setQuery} />}
      {shown.map((person, i) => (
        <PersonRow key={person.id} person={person} first={!i} />
      ))}
      {!shown.length && <Empty icon="user">{people.length ? 'No one by that name.' : 'No accounts yet.'}</Empty>}
    </Card>
  )
}

export function People() {
  return (
    <Page bare head={<PageHead plain title="People" back="Profile" />}>
      <Columns
        parts={[
          { key: 'summary', node: <Summary /> },
          { key: 'list', side: 'right', node: <PeopleList /> },
        ]}
      />
    </Page>
  )
}

const styles = StyleSheet.create({ note: { marginVertical: 16 } })

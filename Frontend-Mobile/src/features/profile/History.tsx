import { useEffect, useEffectEvent, useState } from 'react'
import { View } from 'react-native'
import { Empty, RowItem, Tile } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { label, twelve } from '@/domain/model.js'
import type { OwnEvent } from '@/domain/moving.js'
import { byOwner, historyIcons, historyWords } from '@/domain/people.js'
import { historyName, historyNote } from '@/domain/privacy.js'
import { useApp } from '@/state/app'
import type { PersonEvent } from '@/types'

const moment = (at: string) =>
  label(at.slice(0, 10), { day: 'numeric', month: 'short' }) + ', ' + twelve(at.slice(11, 16))

/** What the super admin did: with one person, with everyone, or with one's own account. */
export function History({ id, mine }: { id?: string; mine?: boolean }) {
  const { accounts } = useApp()
  const person = accounts.people.find((item) => item.id === id)
  const [events, setEvents] = useState<(OwnEvent & Partial<PersonEvent>)[] | null>(null)
  const [message, setMessage] = useState('')
  // Once, when the sheet opens. A list that changes while someone reads it is no help.
  const load = useEffectEvent((): Promise<(OwnEvent & Partial<PersonEvent>)[]> =>
    mine ? accounts.address.history() : accounts.history(person)
  )
  useEffect(() => {
    let here = true
    load().then(
      (found) => here && setEvents(found),
      (error: Error) => here && setMessage(error.message)
    )
    return () => void (here = false)
  }, [])
  return (
    <Sheet title={mine ? historyName : 'Changes'}>
      <Form>
        <Text kind="sub">
          {mine
            ? historyNote
            : 'Kept for a year. It never shows what people do with their own money or account, only when they delete it or answer about a new address.'}
        </Text>
        <Message>{message}</Message>
        {!!events?.length && (
          <View>
            {events.map(({ id, by, name, action, at }, i) => (
              <RowItem
                key={id}
                first={!i}
                lead={<Tile icon={historyIcons[action] ?? 'user'} />}
                title={historyWords[action] ?? 'Account changed'}
                text={[
                  person || mine ? '' : name,
                  mine || byOwner.includes(action) ? '' : by ? 'by ' + by : 'by you',
                  moment(at),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          </View>
        )}
        {events && !events.length && <Empty icon="clock">Nothing yet.</Empty>}
        {!events && !message && <Text color="muted">Looking it up</Text>}
      </Form>
    </Sheet>
  )
}

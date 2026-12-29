import { View } from 'react-native'
import { Button, Buttons, Links, TextButton } from '@/components/buttons'
import { Entries } from '@/components/entries'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { evidence } from '@/domain/evidence.js'
import { asFilters } from '@/domain/filters.js'
import { sum, uid } from '@/domain/model.js'
import { billFrom, type Repeat } from '@/domain/repeats.js'
import { useApp } from '@/state/app'
import type { Row } from '@/types'
import { useConnected } from './connected'
import { Say } from './parts'
import type { AssistantView } from './types'

const limit = 60
const counted = (count: number) => (count === 1 ? '1 entry' : count + ' entries')

function List({ rows }: { rows: Row[] }) {
  return (
    <>
      <Entries rows={rows.slice(0, limit)} dated />
      {rows.length > limit && <Text kind="sub">The newest {limit} are shown.</Text>}
    </>
  )
}

/** Payments that came back by themselves become a bill to check, with the next date after the last one. */
function RepeatChoice({ repeat }: { repeat: Repeat }) {
  const { close } = useApp()
  const { chats, panel } = useConnected()
  return (
    <Buttons>
      <Button
        grow
        onPress={() => {
          void chats.dismiss(repeat.key)
          close()
        }}
      >
        Not a bill
      </Button>
      <Button
        grow
        tone="primary"
        onPress={() =>
          panel({
            view: 'proposal',
            proposal: { kind: 'bills', draft: { bills: [{ ...billFrom(repeat), id: uid(), unsaid: [] }] } },
          })
        }
      >
        Schedule it
      </Button>
    </Buttons>
  )
}

/** The entries a figure was worked out from, looked up again now. `then` is what they were compared with. */
export function Evidence(sheet: Extract<AssistantView, { view: 'rows' }>) {
  const { db, fmt, ask, showEntries } = useApp()
  const { title, filter, then, expected, about, question, repeat } = sheet
  const rows = evidence(db, filter)
  const before = then && evidence(db, then)
  const changed = expected && (expected.count !== rows.length || expected.total !== sum(rows))
  const filters = asFilters(filter)
  return (
    <Sheet title={title} footer={repeat && <RepeatChoice repeat={repeat} />}>
      <Form>
        {about && <Say parts={about} />}
        <Text kind="name">{`${counted(rows.length)}, ${fmt(sum(rows))}`}</Text>
        {changed && (
          <Text color="muted">
            {`The answer was about ${counted(expected.count)}, ${fmt(expected.total)}. Your entries changed since then.`}
          </Text>
        )}
        <View>
          <List rows={rows} />
        </View>
        {before && (
          <View>
            <Text kind="headingSmall" accessibilityRole="header">
              {before.length ? `Before that: ${fmt(sum(before))}` : 'Nothing before that'}
            </Text>
            {before.length > 0 && <List rows={before} />}
          </View>
        )}
        <Links>
          {question && ask && <TextButton onPress={() => ask(question)}>Ask about this</TextButton>}
          {filters && rows.length > 0 && <TextButton onPress={() => showEntries(filters)}>Open in Activity</TextButton>}
        </Links>
      </Form>
    </Sheet>
  )
}

import { View } from 'react-native'
import { Button, Buttons, Links, TextButton } from '@/components/buttons'
import { Entries } from '@/components/entries'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { money, sum, uid } from '@/domain/model.js'
import type { Row } from '@/types'
import { Answer } from './Answer'
import { compare } from './answers.js'
import { Describe } from './Describe'
import { History } from './History'
import { repeatProposal } from './insights.js'
import { Proposal } from './Proposal'
import { start, today } from './sample.js'
import { Settings } from './Settings'
import type { PreviewSheet } from './types'
import { usePreview } from './usePreview'

/** The entries an answer was worked out from. */
function Behind({ rows, prior }: { rows: Row[]; prior?: Row[] }) {
  const { db } = usePreview()
  const live = rows.map(({ id }) => db.rows.find((row) => row.id === id)).filter((row): row is Row => !!row)
  const changed = live.length !== rows.length || sum(live) !== sum(rows)
  return (
    <>
      <View>
        <Text kind="name">{`${rows.length === 1 ? '1 entry' : rows.length + ' entries'}, ${money(sum(rows))}`}</Text>
        {changed ? (
          <Text color="muted">These entries changed after the answer. Ask again for up-to-date figures.</Text>
        ) : (
          <Entries rows={live} dated />
        )}
      </View>
      {prior && (
        <View>
          <Text kind="headingSmall">{`The month before, ${money(sum(prior))}`}</Text>
          <Entries rows={prior} dated />
        </View>
      )}
    </>
  )
}

function Evidence({ id, text, title, rows = [], prior, bills, observation }: Extract<PreviewSheet, { view: 'rows' }>) {
  const { dismiss, dismissed, panel, open, ask, close } = usePreview()
  const context = {
    title: text || title,
    ids: rows.map((row) => row.id),
    previousIds: prior?.map((row) => row.id),
    bills,
    observation: id,
    from: start,
    to: today,
  }
  function dropRepeat() {
    dismiss([...dismissed, 'repeat'])
    close()
  }
  return (
    <Sheet
      title={title}
      footer={
        id === 'repeat' ? (
          <Buttons>
            <Button grow onPress={dropRepeat}>
              Not recurring
            </Button>
            <Button
              grow
              tone="primary"
              onPress={() => panel({ view: 'proposal', proposal: repeatProposal(rows), id: uid() })}
            >
              Review schedule
            </Button>
          </Buttons>
        ) : undefined
      }
    >
      <Form>
        {text && <Text>{text}</Text>}
        {bills ? <Answer answer={{ bills, text: 'Unpaid bills' }} /> : <Behind rows={rows} prior={prior} />}
        {(observation || bills) && (
          <Links>
            {observation && <TextButton onPress={() => ask('', context)}>Ask about this</TextButton>}
            {bills && <TextButton onPress={() => open('cash')}>Check cash balance</TextButton>}
          </Links>
        )}
      </Form>
    </Sheet>
  )
}

function MonthlyReview({ to }: { to: string }) {
  const { db } = usePreview()
  return (
    <Sheet title="Monthly review">
      <Answer answer={compare(db, to, true, db.goals)} />
    </Sheet>
  )
}

export function PreviewPanel(sheet: PreviewSheet) {
  switch (sheet.view) {
    case 'settings':
      return <Settings />
    case 'history':
      return <History />
    case 'review':
      return <MonthlyReview to={sheet.to} />
    case 'rows':
      return <Evidence {...sheet} />
    case 'proposal':
      return <Proposal proposal={sheet.proposal} id={sheet.id} />
    case 'stale':
      return (
        <Sheet title="Schedule changed">
          <Text color="muted">Ask again for the latest unpaid dates.</Text>
        </Sheet>
      )
    default:
      return <Describe kind={sheet.view} />
  }
}

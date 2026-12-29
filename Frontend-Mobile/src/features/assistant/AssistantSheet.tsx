import { View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Pair } from '@/components/cards'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import { forecast } from '@/domain/forecast.js'
import { useApp } from '@/state/app'
import { Chats } from './Chats'
import { Describe } from './Describe'
import { Evidence } from './Evidence'
import { BillsForm } from './forms/BillsForm'
import { EntriesForm } from './forms/EntriesForm'
import { GoalForm } from './forms/GoalForm'
import { HintForm } from './forms/HintForm'
import { LimitForm } from './forms/LimitForm'
import { Purchase } from './forms/Purchase'
import { SetupForm } from './forms/SetupForm'
import { GoalSheet } from './Goals'
import { Say } from './parts'
import { Settings } from './Settings'
import type { AssistantView, Proposal } from './types'

/** Everything that is due before the next salary, in the order it is due. */
function Ahead({ about, question }: Extract<AssistantView, { view: 'ahead' }>) {
  const { db, today, fmt, ask, items, open } = useApp()
  const plan = forecast(db, today)
  return (
    <Sheet title="Before payday">
      <Form>
        <Say parts={about} />
        {plan ? (
          <View>
            <Pair name="Cash now" value={fmt(plan.cash)} onPress={() => open('cash')} />
            {plan.bills.map((item) => {
              const live = items.find(({ key }) => key === item.key)
              return (
                <Pair
                  key={item.key}
                  name={`${item.b.name}, ${fullDate(item.due)}`}
                  value={item.amount == null ? 'No amount yet' : (item.estimate ? 'about ' : '') + fmt(item.amount)}
                  onPress={live && (() => open('bill', { item: live, b: live.b }))}
                />
              )
            })}
            {plan.loans.map((loan) => (
              <Pair
                key={loan.id}
                name={[loan.note, loan.due && fullDate(loan.due)].filter(Boolean).join(', ')}
                value={fmt(loan.rest)}
              />
            ))}
          </View>
        ) : (
          <Text>Set your payday to see what is due before it.</Text>
        )}
        {ask && question && <TextButton onPress={() => ask(question)}>Ask about this</TextButton>}
      </Form>
    </Sheet>
  )
}

function ProposalForm({ proposal }: { proposal: Proposal }) {
  switch (proposal.kind) {
    case 'entries':
      return <EntriesForm proposal={proposal} />
    case 'bills':
      return <BillsForm proposal={proposal} />
    case 'goal':
      return <GoalForm proposal={proposal} />
    case 'budget':
      return <LimitForm proposal={proposal} />
    case 'setup':
      return <SetupForm proposal={proposal} />
    case 'hint':
      return <HintForm proposal={proposal} />
  }
}

export function AssistantSheet(sheet: AssistantView) {
  switch (sheet.view) {
    case 'settings':
      return <Settings />
    case 'history':
      return <Chats />
    case 'rows':
      return <Evidence {...sheet} />
    case 'ahead':
      return <Ahead {...sheet} />
    case 'purchase':
      return <Purchase />
    case 'goal':
      return <GoalSheet id={sheet.id} />
    case 'proposal':
      return <ProposalForm proposal={sheet.proposal} />
    default:
      return <Describe kind={sheet.view} />
  }
}

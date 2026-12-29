import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Pair } from '../../components/controls.jsx'
import { fullDate } from '../../domain/bills.js'
import { forecast } from '../../domain/forecast.js'
import { Say } from './Say.jsx'
import { Chats } from './Chats.jsx'
import { Describe } from './Describe.jsx'
import { Evidence } from './Evidence.jsx'
import { BillsForm } from './forms/BillsForm.jsx'
import { EntriesForm } from './forms/EntriesForm.jsx'
import { GoalForm } from './forms/GoalForm.jsx'
import { HintForm } from './forms/HintForm.jsx'
import { LimitForm } from './forms/LimitForm.jsx'
import { Purchase } from './forms/Purchase.jsx'
import { SetupForm } from './forms/SetupForm.jsx'
import { GoalSheet } from './Goals.jsx'
import { Settings } from './Settings.jsx'
import { proposalNames } from './words.js'

const forms = {
  entries: EntriesForm,
  bills: BillsForm,
  goal: GoalForm,
  budget: LimitForm,
  setup: SetupForm,
  hint: HintForm,
}

function Proposal({ modal }) {
  const Form = forms[modal.proposal.kind]
  return <Form proposal={modal.proposal} />
}

// Everything that is due before the next salary, in the order it is due.
function Ahead({ modal }) {
  const { db, today, fmt, ask, items, open } = useApp()
  const plan = forecast(db, today)
  if (!plan) return <p>Set your payday to see what is due before it.</p>
  return (
    <div className="form ai-form">
      <p>
        <Say parts={modal.about} />
      </p>
      <div>
        <Pair name="Cash now" value={fmt(plan.cash)} onClick={() => open('cash')} />
        {plan.bills.map((item) => {
          const live = items.find(({ key }) => key === item.key)
          return (
            <Pair
              key={item.key}
              name={`${item.b.name}, ${fullDate(item.due)}`}
              value={item.amount == null ? 'No amount yet' : (item.estimate ? 'about ' : '') + fmt(item.amount)}
              onClick={live ? () => open('bill', { item: live, b: live.b }) : undefined}
            />
          )
        })}
        {plan.loans.map((loan) => (
          <Pair key={loan.id} name={`${loan.note}, ${fullDate(loan.due)}`} value={fmt(loan.rest)} />
        ))}
      </div>
      {ask && (
        <button type="button" className="text-button" onClick={() => ask(modal.question)}>
          Ask about this
        </button>
      )}
    </div>
  )
}

const views = {
  settings: ['Assistant', Settings],
  history: ['Your chats', Chats],
  entries: ['Describe entries', () => <Describe kind="entries" />],
  bills: ['Describe bills', () => <Describe kind="bills" />],
  setup: ['Start with a sentence', () => <Describe kind="setup" />],
  rows: ['Entries', Evidence],
  ahead: ['Before payday', Ahead],
  purchase: ['Before payday', Purchase],
  goal: ['Savings goal', GoalSheet],
  proposal: ['', Proposal],
}

export default function AssistantSheet({ modal, back }) {
  const [title, Content] = views[modal.view]
  const name = modal.proposal && proposalNames[modal.proposal.kind][1]
  return (
    <Dialog title={modal.title || name || title} back={back} wide={modal.view === 'rows'}>
      <Content modal={modal} />
    </Dialog>
  )
}

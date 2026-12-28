import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Entries } from '../../components/entries.jsx'
import { money, sum, uid } from '../../domain/model.js'
import { compare } from './answers.js'
import { Answer } from './Answer.jsx'
import { Describe } from './Describe.jsx'
import { History } from './History.jsx'
import { repeatProposal } from './insights.js'
import { Proposal } from './Proposal.jsx'
import { start, today } from './sample.js'
import { Settings } from './Settings.jsx'

const titles = {
  settings: 'AI preview',
  history: 'Chat history',
  setup: 'Start with a sentence',
  bills: 'Describe bills',
  entries: 'Describe entries',
  review: 'Monthly review',
  stale: 'Schedule changed',
}
const proposalTitles = {
  goal: 'Savings goal',
  purchase: 'Before payday',
  setup: 'Review starting plan',
  entries: 'Review entries',
  budget: 'January budget',
  bills: 'Review bills',
}

// The entries an answer was worked out from.
function Rows({ rows, prior }) {
  const { db } = useApp()
  const live = rows.map((row) => db.rows.find((other) => other.id === row.id)).filter(Boolean)
  const changed = live.length !== rows.length || sum(live) !== sum(rows)
  return (
    <>
      <strong>
        {rows.length === 1 ? '1 entry' : rows.length + ' entries'}, {money(sum(rows))}
      </strong>
      {changed ? (
        <p>These entries changed after the answer. Ask again for up-to-date figures.</p>
      ) : (
        <Entries rows={live} dated />
      )}
      {prior && (
        <>
          <h3 className="heading small">The month before, {money(sum(prior))}</h3>
          <Entries rows={prior} dated />
        </>
      )}
    </>
  )
}

function Evidence({ modal }) {
  const { assist, open, ask, close } = useApp()
  const { id, text, title, rows = [], prior, bills, observation } = modal
  const context = {
    title: text || title,
    ids: rows.map((row) => row.id),
    previousIds: prior?.map((row) => row.id),
    bills,
    observation: id,
    from: start,
    to: today,
  }
  return (
    <div className="form ai-form">
      {text && <p>{text}</p>}
      {bills ? <Answer answer={{ bills, text: 'Unpaid bills' }} /> : <Rows rows={rows} prior={prior} />}
      {id === 'repeat' && (
        <div className="buttons">
          <button
            type="button"
            className="btn"
            onClick={() => {
              assist.dismiss([...assist.dismissed, 'repeat'])
              close()
            }}
          >
            Not recurring
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => assist.panel('proposal', { proposal: repeatProposal(rows), id: uid() })}
          >
            Review schedule
          </button>
        </div>
      )}
      {(observation || bills) && (
        <div className="ai-links">
          {observation && (
            <button type="button" className="text-button" onClick={() => ask('', context)}>
              Ask about this
            </button>
          )}
          {bills && (
            <button type="button" className="text-button" onClick={() => open('cash')}>
              Check cash balance
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function PreviewDialog({ modal, back }) {
  const { db } = useApp()
  const { view, proposal, to } = modal
  const views = {
    settings: () => <Settings />,
    history: () => <History />,
    review: () => <Answer answer={compare(db, to, true, db.goals)} />,
    rows: () => <Evidence modal={modal} />,
    proposal: () => <Proposal modal={modal} />,
    stale: () => <p>Ask again for the latest unpaid dates.</p>,
  }
  return (
    <Dialog title={modal.title || titles[view] || proposalTitles[proposal?.kind]} back={back}>
      {views[view]?.() || <Describe kind={view} />}
    </Dialog>
  )
}

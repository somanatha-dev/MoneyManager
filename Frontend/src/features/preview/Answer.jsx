import { useApp } from '../../app/context.js'
import { Pair } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { fullDate } from '../../domain/bills.js'
import { money } from '../../domain/model.js'

const reviewLabels = {
  entries: 'Review entries',
  goal: 'Review savings goal',
  setup: 'Review starting plan',
  bills: 'Review bills',
  budget: 'Review budget',
  purchase: 'Explore purchase',
}

function Changes({ groups }) {
  const { panel } = useApp().assist
  const most = Math.max(1, ...groups.map((group) => Math.abs(group.diff)))
  return (
    <div className="ai-changes">
      <h3 className="heading small">Change by category</h3>
      {groups.map((group) => (
        <button
          key={group.name}
          type="button"
          onClick={() => panel('rows', { rows: group.now, prior: group.then, title: group.name })}
        >
          <span>{group.name}</span>
          <i aria-hidden="true">
            <b className={group.diff < 0 ? 'less' : ''} style={{ width: (Math.abs(group.diff) * 100) / most + '%' }} />
          </i>
          <strong>
            {group.diff > 0 ? '+' : ''}
            {money(group.diff)}
          </strong>
        </button>
      ))}
    </div>
  )
}

function DueBill({ item }) {
  const { items, open, assist } = useApp()
  const live = items.find((other) => other.key === item.key)
  return (
    <button
      type="button"
      className="row"
      onClick={() => (live ? open('bill', { item: live, b: live.b }) : assist.panel('stale'))}
    >
      <span className="row-text">
        <strong>{item.b.name}</strong>
        <small>{fullDate(item.due)}</small>
      </span>
      <span className="row-amount">
        {item.amount == null ? 'Amount pending' : (item.estimate ? 'about ' : '') + money(item.amount)}
      </span>
      <Icon name="right" size={17} />
    </button>
  )
}

export function Answer({ answer, id }) {
  const { db, assist, open } = useApp()
  const { text, metrics = [], groups = [], bills = [], source, action, proposal } = answer
  return (
    <div className="ai-answer">
      <p>{text}</p>
      {metrics.map(({ name, value, rows }) => (
        <Pair
          key={name}
          name={name}
          value={money(value)}
          onClick={rows?.length ? () => assist.panel('rows', { rows, title: name }) : undefined}
        />
      ))}
      {groups.length > 0 && <Changes groups={groups} />}
      {bills.map((item) => (
        <DueBill key={item.key} item={item} />
      ))}
      {source && <small className="note">{source}</small>}
      {action && (
        <button type="button" className="btn" onClick={() => open(action)}>
          Add bill
        </button>
      )}
      {proposal && db.confirmed?.includes(id) && (
        <strong className="receipt">
          <Icon name="check" size={18} />
          Confirmed in preview
        </strong>
      )}
      {proposal && !db.confirmed?.includes(id) && (
        <button type="button" className="btn primary" onClick={() => assist.panel('proposal', { proposal, id })}>
          {reviewLabels[proposal.kind]}
        </button>
      )}
    </div>
  )
}

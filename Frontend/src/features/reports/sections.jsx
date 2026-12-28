import { useApp } from '../../app/context.js'
import { Empty } from '../../components/controls.jsx'
import { levelColors } from '../../components/charts/colors.js'
import { SplitBar } from '../../components/charts/parts.jsx'
import { expenses, levels, names, sum } from '../../domain/model.js'
import { FlowChart } from './FlowChart.jsx'
import { flowParts } from './story.js'

// Everything spent, split by how necessary it was. `range` limits the lists it opens.
export function NeedsSplit({ data, range }) {
  const { fmt, open, prefs } = useApp()
  const rows = expenses(data.rows)
  if (!rows.length) return <Empty icon="pie">Nothing spent yet.</Empty>
  const parts = levels.map((name, level) => ({
    key: name,
    value: sum(rows.filter((row) => row.level === level)),
    color: levelColors[level],
  }))
  return (
    <div>
      <SplitBar parts={parts} hidden={prefs.hidden} />
      <div className="needs-legend">
        {parts.map(({ key, value, color }, level) => (
          <button type="button" key={key} onClick={() => open('priority', { level, ...range })}>
            <span>
              <i className="swatch" style={{ background: color }} />
              {key}
            </span>
            <strong>{fmt(value)}</strong>
          </button>
        ))}
      </div>
    </div>
  )
}

// Where the money went, as ribbons and as a list.
export function FlowSummary({ data, range }) {
  const { fmt, open, prefs } = useApp()
  const { incoming, outgoing } = flowParts(data)
  if (!incoming.length) return <Empty icon="flow">No money moved.</Empty>
  return (
    <div className="flow">
      {!prefs.hidden && <FlowChart incoming={incoming} outgoing={outgoing} />}
      {outgoing.map(({ key, name, value, type, color }) => {
        const Tag = type ? 'button' : 'div'
        return (
          <Tag
            key={key}
            className="row"
            type={type && 'button'}
            onClick={type && (() => open('list', { type, title: names[type], ...range }))}
          >
            <i className="swatch" style={{ background: color }} />
            <span className="row-text">
              <strong>{name}</strong>
            </span>
            <span className="row-amount">{fmt(value)}</span>
          </Tag>
        )
      })}
    </div>
  )
}

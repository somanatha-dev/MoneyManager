import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { levelColors } from '../../components/charts/colors.js'
import { SplitBar } from '../../components/charts/parts.jsx'
import { Empty } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { spentByCategory, topLeak } from '../../domain/insights.js'
import { expenses, label, levels, sum } from '../../domain/model.js'
import { FlowSummary, NeedsSplit } from './sections.jsx'
import { avoidableStory, categoryChanges, changeStory, incomeStory, previousName } from './story.js'

export function NeedsCard({ data, range }) {
  const { db, fmt, prefs, assist } = useApp()
  const rows = expenses(data.rows)
  const leak = topLeak(db, rows)
  const biggest = rows
    .filter((row) => row.level === 2)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
  return (
    <section className="card report-needs" id="report-needs">
      <h2 className="heading">
        {leak ? `${fmt(leak.total)} you marked unnecessary` : 'Nothing marked unnecessary'}
      </h2>
      {leak && !prefs.hidden && <p className="sub">{avoidableStory(rows, leak)}</p>}
      <NeedsSplit data={data} range={range} />
      {biggest.length > 0 && <Entries rows={biggest} brief />}
      {assist?.reports({ period: range, rows })}
    </section>
  )
}

export function CategoryCard({ data, range }) {
  const { db, fmt, open, prefs } = useApp()
  const rows = expenses(data.rows)
  const groups = spentByCategory(db, rows)
  return (
    <section className="card report-categories">
      <CardHead title="By category">
        {groups.length > 0 && (
          <button
            type="button"
            className="text-button"
            onClick={() => open('list', { ...range, type: 'expense', title: 'Everything you spent' })}
          >
            See all
          </button>
        )}
      </CardHead>
      <div className="legend">
        {levels.map((name, level) => (
          <span key={name}>
            <i className="swatch" style={{ background: levelColors[level] }} />
            {name}
          </span>
        ))}
      </div>
      {groups.map((cat) => {
        const own = rows.filter((row) => row.cat === cat.id)
        const parts = levels.map((name, level) => ({
          key: name,
          value: sum(own.filter((row) => row.level === level)),
          color: levelColors[level],
        }))
        return (
          <button
            type="button"
            className="category-bar"
            key={cat.id}
            onClick={() => open('breakdown', { ...range, cat: cat.id, level: '' })}
          >
            <span className="between">
              <strong>{cat.name}</strong>
              <span className="row-amount">{fmt(cat.amount)}</span>
            </span>
            <span style={{ width: prefs.hidden ? '100%' : Math.max(6, (100 * cat.amount) / groups[0].amount) + '%' }}>
              <SplitBar parts={parts} hidden={prefs.hidden} thin />
            </span>
          </button>
        )
      })}
      {!groups.length && <Empty icon="pie">Nothing spent yet.</Empty>}
    </section>
  )
}

export function FlowCard({ data, range }) {
  const { fmt, open } = useApp()
  return (
    <section className="card report-flow" id="report-flow">
      <h2 className="heading">
        {data.cash < 0 ? `You were ${fmt(-data.cash)} short` : `${fmt(data.cash)} is still yours`}
      </h2>
      <p className="sub">{incomeStory(data, fmt)}</p>
      <FlowSummary data={data} range={range} />
      <button type="button" className="text-button" onClick={() => open('cash', range)}>
        See every step
      </button>
    </section>
  )
}

function ChangeRow({ change, scale, range }) {
  const { fmt, open, prefs } = useApp()
  const { cat, now, then, gap } = change
  const size = prefs.hidden ? 0 : (Math.abs(gap) / scale) * 100
  return (
    <button
      type="button"
      className="row change"
      onClick={() => open('breakdown', { ...range, cat: cat.id, level: '' })}
    >
      <span className="row-text">
        <strong>{cat.name}</strong>
        <small>{`${fmt(then)} to ${fmt(now)}`}</small>
      </span>
      <span className="change-bar" aria-hidden="true">
        <span>{gap < 0 && <i style={{ width: size + '%' }} />}</span>
        <span>{gap > 0 && <i style={{ width: size + '%' }} />}</span>
      </span>
      <span className="row-amount">{gap ? (gap > 0 ? '+' : '−') + fmt(Math.abs(gap)) : 'Same'}</span>
    </button>
  )
}

export function CompareCard({ data, previous, period, kind }) {
  const { db, fmt, open } = useApp()
  const gap = data.expense - previous.expense
  const before = previousName(kind, period)
  const changes = categoryChanges(db, data.rows, previous.rows)
  const scale = Math.max(1, ...changes.map((change) => Math.abs(change.gap)))
  const { from, to, prevFrom, prevTo } = period
  return (
    <section className="card report-compare">
      <h2 className="heading">
        {!previous.expense
          ? 'Nothing earlier to compare'
          : gap
            ? `${fmt(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${before}`
            : `The same as ${before}`}
      </h2>
      <p className="sub">{changeStory(changes)}</p>
      {changes.slice(0, 7).map((change) => (
        <ChangeRow key={change.cat.id} change={change} scale={scale} range={{ from, to }} />
      ))}
      {!changes.length && <Empty icon="bars">Nothing spent in either.</Empty>}
      <button type="button" className="text-button" onClick={() => open('dayList', { from: prevFrom, to: prevTo })}>
        {`${label(prevFrom)} to ${label(prevTo)}: ${fmt(previous.expense)}`}
      </button>
    </section>
  )
}

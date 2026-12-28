import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Bar, Empty, Pair, Segments } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { expenses, label, levels, ratio, sum } from '../../domain/model.js'

const colors = ['var(--level-1)', 'var(--level-2)', 'var(--level-3)']

export function Priority({ rows, from, to }) {
  const { fmt, prefs, open } = useApp()
  const total = sum(rows)
  if (!total) return <Empty icon="pie">No expenses in this period.</Empty>
  return (
    <div className="priority-ranks">
      {levels.map((name, level) => {
        const amount = sum(rows.filter((row) => row.level === level))
        const share = ratio(amount, total)
        return (
          <button
            className="rank"
            type="button"
            key={name}
            onClick={() => open('priority', { level, from, to })}
          >
            <span className="between">
              <span className="rank-label">
                <i style={{ background: colors[level] }} />
                {name}
              </span>
              <strong className="money">
                {fmt(amount)}
                <small>{prefs.hidden ? '•••' : share + '%'}</small>
                <Icon name="right" size={15} />
              </strong>
            </span>
            <Bar value={prefs.hidden ? 0 : share} color={colors[level]} />
          </button>
        )
      })}
    </div>
  )
}

export function Matrix({ rows, from, to }) {
  const { db, fmt, prefs, open } = useApp()
  const [selected, setSelected] = useState('Necessary')
  const level = levels.indexOf(selected)
  const groups = db.cats
    .map((category) => ({ ...category, rows: rows.filter((row) => row.cat === category.id) }))
    .filter((group) => group.rows.length)
    .sort((a, b) => sum(b.rows) - sum(a.rows))
  const mobile = groups
    .map((group) => ({ ...group, amount: sum(group.rows.filter((row) => row.level === level)) }))
    .filter((group) => group.amount)
    .sort((a, b) => b.amount - a.amount)
  const priorityTotal = sum(rows.filter((row) => row.level === level))
  if (!rows.length) return <Empty icon="pie">Add expenses to see how spending breaks down.</Empty>
  return (
    <>
      <Priority rows={rows} from={from} to={to} />
      <div className="matrix">
        <h3>Category breakdown</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {levels.map((name) => (
                <th scope="col" key={name}>
                  {name}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.id}>
                <th scope="row">{group.name}</th>
                {[...levels, 'Total'].map((name, index) => {
                  const value = sum(
                    group.rows.filter((row) => index === levels.length || row.level === index)
                  )
                  return (
                    <td key={name}>
                      <button
                        type="button"
                        disabled={!value}
                        aria-label={group.name + ' ' + name + ' ' + fmt(value)}
                        onClick={() =>
                          open('breakdown', { cat: group.id, level: index === 3 ? '' : index, from, to })
                        }
                        style={value && index < 3 ? { '--cell': colors[index] } : undefined}
                      >
                        {fmt(value)}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {levels.map((name, index) => (
                <td key={name}>{fmt(sum(rows.filter((row) => row.level === index)))}</td>
              ))}
              <td>{fmt(sum(rows))}</td>
            </tr>
          </tfoot>
        </table>
        <div className="mobile-matrix">
          <Segments label="Category priority" values={levels} value={selected} select={setSelected} />
          {mobile.length ? (
            mobile.map((group) => (
              <button
                className="rank"
                key={group.id}
                type="button"
                onClick={() => open('breakdown', { cat: group.id, level, from, to })}
              >
                <span className="between">
                  {group.name}
                  <strong className="money">
                    {fmt(group.amount)}
                    <Icon name="right" size={15} />
                  </strong>
                </span>
                <Bar
                  value={prefs.hidden ? 0 : ratio(group.amount, priorityTotal)}
                  color={colors[level]}
                />
              </button>
            ))
          ) : (
            <Empty>No expenses in this priority.</Empty>
          )}
        </div>
      </div>
    </>
  )
}

export function Comparison({ db, period, current, previous }) {
  const { fmt, open, prefs } = useApp()
  const max = Math.max(current.expense, previous.expense)
  const difference = current.expense - previous.expense
  const changes = db.cats
    .map((cat) => ({
      ...cat,
      amount:
        sum(expenses(current.rows).filter((row) => row.cat === cat.id)) -
        sum(expenses(previous.rows).filter((row) => row.cat === cat.id)),
    }))
    .filter((cat) => cat.amount)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 3)
  return (
    <div className="comparison">
      {[
        [current, period.from, period.to, 'Selected period'],
        [previous, period.prevFrom, period.prevTo, 'Previous period'],
      ].map(([item, from, to, title], index) => (
        <button className="rank" key={title} type="button" onClick={() => open('dayList', { from, to })}>
          <span className="between">
            <span>
              <strong>{title}</strong>
              <small>
                {label(from)} – {label(to, { day: 'numeric', month: 'short', year: 'numeric' })}
              </small>
            </span>
            <strong className="money">
              {fmt(item.expense)}
              <Icon name="right" size={15} />
            </strong>
          </span>
          <Bar
            value={prefs.hidden ? 0 : ratio(item.expense, max)}
            color={index ? 'var(--axis)' : 'var(--accent)'}
          />
        </button>
      ))}
      <p>
        {difference
          ? fmt(Math.abs(difference)) +
            (difference > 0
              ? ' more spent than the previous period.'
              : ' less spent than the previous period.')
          : 'Spending was the same across both periods.'}
      </p>
      {changes.length > 0 && (
        <div className="report-changes">
          <h3>Largest category changes</h3>
          {changes.map((cat) => (
            <Pair
              key={cat.id}
              name={cat.name}
              value={fmt(cat.amount, true)}
              onClick={() =>
                open('breakdown', { cat: cat.id, level: '', from: period.from, to: period.to })
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}

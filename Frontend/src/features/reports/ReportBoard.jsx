import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Empty, IconButton, Pair, Segments } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { spendingGroups } from '../../domain/chartData.js'
import { datePart, expenses, label, levels, ratio, sum } from '../../domain/model.js'

const shortDay = (day) => label(day, { weekday: 'short' })

const fullDay = (day) => label(day, { weekday: 'short', month: 'short', day: 'numeric' })

const exact = (day) => label(day, { year: 'numeric', month: 'short', day: 'numeric' })

const rankColour = (i) => `var(--rank-${(i % 5) + 1})`

function Ranked({ data, period, level, select, active }) {
  const { db, fmt, prefs, open } = useApp()
  const rows = expenses(data.rows).filter((r) => level == null || r.level === level)
  const total = sum(rows)
  const groups = db.cats
    .map((c) => ({ ...c, value: sum(rows.filter((r) => r.cat === c.id)) }))
    .filter((c) => c.value)
    .sort((a, b) => b.value - a.value)
  return (
    <div className="ranking">
      {level == null ? (
        <div className="between">
          <h2>Spending by category</h2>
          <button
            className="text-button"
            onClick={() => open('list', { ...period, type: 'expense', title: 'Expenses' })}
          >
            See all <Icon name="right" />
          </button>
        </div>
      ) : (
        <>
          <small>{levels[level]} spending</small>
          <strong className="big-total">{fmt(total)}</strong>
        </>
      )}
      {groups.map((c, i) => (
        <button
          key={c.id}
          className="ranking-row"
          aria-pressed={select ? active === c.id : undefined}
          onClick={() =>
            select ? select(c.id) : open('breakdown', { ...period, level: '', cat: c.id })
          }
        >
          <strong>{c.name}</strong>
          <span className="track" aria-hidden="true">
            <i
              style={{
                width: (prefs.hidden ? 0 : (100 * c.value) / (select ? total : groups[0].value)) + '%',
                background: rankColour(i),
              }}
            />
          </span>
          <b>
            {fmt(c.value)}
            {select && !prefs.hidden ? ' · ' + ratio(c.value, total) + '%' : ''}
          </b>
        </button>
      ))}
      {!groups.length && <Empty>No purchases in this period.</Empty>}
    </div>
  )
}

function PriorityDetail({ data, period, priority, categorySelection }) {
  const { db, fmt, prefs } = useApp()
  const [level, set] = priority
  const [choice, pick] = categorySelection
  const rows = expenses(data.rows)
  const group = rows.filter((r) => r.level === level)
  const category = db.cats.find((c) => c.id === choice)
  const entries = group.filter((r) => r.cat === choice)
  const total = sum(entries)
  return (
    <section className="priority-mobile">
      <Segments
        values={levels}
        label="Category priority"
        value={levels[level]}
        select={(v) => {
          set(levels.indexOf(v))
          pick(null)
        }}
      />
      <div className="paper">
        <Ranked data={data} period={period} level={level} active={choice} select={pick} />
      </div>
      {category && (
        <div className="selection" key={choice}>
          <div className="between">
            <h2>{category.name}</h2>
            <strong>{fmt(total)}</strong>
          </div>
          {!prefs.hidden && (
            <p>
              {ratio(total, sum(group))}% of {levels[level]} spending and{' '}
              {ratio(total, sum(rows.filter((r) => r.cat === choice)))}% of{' '}
              {fmt(sum(rows.filter((r) => r.cat === choice)))} spent on {category.name}.
            </p>
          )}
          <Entries rows={entries} dated />
        </div>
      )}
    </section>
  )
}

function Bars({ buckets, selected, choose, kind }) {
  const { fmt, prefs } = useApp()
  const sameMonth = datePart(buckets[0].a) === datePart(buckets.at(-1).b)
  const max = Math.max(1, ...buckets.map((t) => t.amount || 0))
  if (prefs.hidden) return <Empty icon="lock">Amounts hidden</Empty>
  return (
    <div className="bar-chart" role="group" aria-label="Spending by date">
      {buckets.map((t) => {
        const day = t.a === t.b
        const status = t.future
          ? 'Future'
          : !day
            ? ''
            : !t.checked
              ? 'Needs review'
              : t.amount
                ? 'Reviewed'
                : 'No spend'
        const title =
          (day ? fullDay(t.a) : label(t.a) + ' – ' + label(t.b)) +
          (t.future ? '' : ' · ' + fmt(t.amount)) +
          ' ' +
          status
        return (
          <button
            key={t.a}
            aria-label={title}
            aria-pressed={selected.a === t.a}
            title={title}
            disabled={t.future}
            onClick={() => choose(t.a)}
          >
            <span className="column">
              <span
                className={'column-fill' + (!t.amount ? ' zero' : '')}
                style={{ height: (100 * t.amount) / max + '%' }}
              />
            </span>
            <span className="column-name">
              {kind === 'Year' ? (
                label(t.a, { month: 'short' }).slice(0, 3)
              ) : buckets.length > 7 ? (
                sameMonth ? (
                  +t.a.slice(-2)
                ) : (
                  label(t.a)
                )
              ) : day ? (
                <>
                  {shortDay(t.a)}
                  <span className="desk-copy"> {+t.a.slice(-2)}</span>
                </>
              ) : (
                label(t.a)
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function SelectedDay({ point }) {
  const { fmt, open, navigate, selectDay, setFilters, filters } = useApp()
  const day = point.a === point.b
  const count = point.rows.length
  const status = !point.checked ? 'Needs review' : count ? 'Reviewed' : 'No spend'
  return (
    <aside className="chosen-day selection" key={point.a}>
      <div className="between">
        <h2>
          {day && point.checked ? (
            <>
              <span className="desk-copy">{fullDay(point.a)}</span>
              <button
                className="phone-copy reviewed-date"
                onClick={() => open('review', { date: point.a })}
              >
                {fullDay(point.a)} <Icon name="check" size={16} />
                <span className="sr-only">
                  {status} · {count} expenses
                </span>
              </button>
            </>
          ) : day ? (
            fullDay(point.a)
          ) : (
            label(point.a) + ' – ' + label(point.b)
          )}
        </h2>
        <strong className="figure">{fmt(point.amount)}</strong>
      </div>
      <div className={'between chosen-meta' + (day && point.checked ? ' desk-copy' : '')}>
        <small>
          {count} {count === 1 ? 'expense' : 'expenses'}
        </small>
        {day && (
          <button
            className={point.checked ? 'checked' : 'check-needed'}
            onClick={() => open('review', { date: point.a })}
          >
            <Icon name={point.checked ? 'check' : 'clock'} size={16} />
            {status}
          </button>
        )}
      </div>
      <Entries
        rows={point.rows}
        dated={!day}
        empty={point.checked ? 'No spend confirmed.' : 'No recorded expenses.'}
      />
      {day ? (
        <button
          className="text-button"
          onClick={() => {
            selectDay(point.a)
            setFilters({ ...filters, view: 'Calendar' })
            navigate('Activity')
          }}
        >
          Open day in Activity <Icon name="out" />
        </button>
      ) : (
        <button className="text-button" onClick={() => open('dayList', { from: point.a, to: point.b })}>
          View individual days <Icon name="right" />
        </button>
      )}
    </aside>
  )
}

function CashOverview({ data }) {
  const { fmt, prefs } = useApp()
  const incoming = data.salary + data.income + data.borrow
  const outgoing = data.expense + data.repay + data.invest
  return (
    <div className="paper flow-paper">
      <strong>Cash balance</strong>
      <strong className="big-total">{fmt(data.cash)}</strong>
      <div className="between">
        <span>{fmt(incoming)} in</span>
        <span>{fmt(outgoing)} out</span>
      </div>
      {!prefs.hidden && (
        <div className="cash-bar">
          <span style={{ flex: incoming }} />
          <span style={{ flex: outgoing }} />
        </div>
      )}
    </div>
  )
}

export function ReportBoard({
  data,
  previous,
  period,
  kind,
  setKind,
  step,
  pending,
  custom,
  setCustom,
  matrix,
  statement,
  flow,
  comparison,
  barSelection,
  priority,
  categorySelection,
}) {
  const { assist, db, report, setReport, today, fmt, open } = useApp()
  const { from, to } = period
  const [selection, choose] = barSelection
  const buckets = spendingGroups(period, kind, data.rows, db.reviewed)
  const point =
    buckets.find((t) => t.a === selection && !t.future) || buckets.filter((t) => !t.future).at(-1)
  const [showRange, toggleRange] = useState(false)
  const spending = report === 'Spending'
  const windowLabel =
    from === to
      ? exact(from)
      : label(from) +
        (from.slice(0, 4) !== to.slice(0, 4) ? ' ' + from.slice(0, 4) : '') +
        ' – ' +
        exact(to)
  const ranges = ['Week', 'Month', 'Year', 'Custom']
  function change(v) {
    choose(null)
    setKind(v)
  }
  const controls = (
    <div className="edge-frame">
      <Segments label="Report period" values={ranges} value={kind} select={change} />
    </div>
  )
  const notice = pending.length > 0 && (
    <button className="incomplete" onClick={() => open('review', { date: pending[0] })}>
      <Icon name="clock" size={14} />
      {pending.length === 1
        ? (kind === 'Week' ? shortDay(pending[0]) : label(pending[0])) + ' needs review'
        : pending.length + ' days to review'}
    </button>
  )
  return (
    <div className="report-board">
      <div className="report-head">
        <h1>Reports</h1>
        <Segments
          label="Report view"
          values={['Spending', 'Priorities', 'Money flow', 'Compare']}
          value={report}
          select={setReport}
        />
        <div
          id="report-range"
          className={'period-control' + (spending && !showRange ? ' collapsed-range' : '')}
        >
          <IconButton
            label="Previous report period"
            icon="left"
            disabled={kind === 'Custom'}
            onClick={() => {
              step(-1)
              choose(null)
            }}
          />
          <label>
            <Icon name="calendar" />
            {windowLabel}
            <Icon name="down" size={16} />
            <select
              aria-label="Select report period"
              value={kind}
              onChange={(e) => change(e.target.value)}
            >
              {['Day', ...ranges].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <IconButton
            label="Next report period"
            icon="right"
            disabled={kind === 'Custom' || to >= today}
            onClick={() => {
              step(1)
              choose(null)
            }}
          />
        </div>
      </div>
      {kind === 'Custom' && (
        <div className="range-fields">
          {['From', 'To'].map((s, i) => (
            <label key={s}>
              {s}
              <input
                aria-label={i ? 'Report end' : 'Report start'}
                type="date"
                min={i ? from : undefined}
                max={i ? today : to}
                value={custom[i]}
                onChange={(e) => {
                  const v = e.target.value
                  if (v && e.target.validity.valid) {
                    setCustom(i ? [from, v] : [v, to])
                    choose(null)
                  }
                }}
              />
            </label>
          ))}
        </div>
      )}
      {assist?.reports({ period, point, rows: data.rows, level: priority[0], category: categorySelection[0] })}
      {!spending && (
        <div className="other-range">
          {controls}
          {notice}
        </div>
      )}
      {spending ? (
        <div className="analysis-layout">
          <div className="graph-stack">
            <div className="paper expense-paper">
              <div className="between">
                <strong>Recorded expenses</strong>
                <small className="desk-copy">{windowLabel}</small>
                <button
                  className="phone-copy date-trigger"
                  aria-expanded={showRange}
                  aria-controls="report-range"
                  onClick={() => toggleRange((v) => !v)}
                >
                  {windowLabel}
                  <Icon name="down" size={15} />
                </button>
              </div>
              <button
                className="big-total"
                onClick={() => open('list', { from, to, type: 'expense', title: 'Recorded expenses' })}
              >
                {fmt(data.expense)}
              </button>
              <div className="between bar-info">
                {notice}
                <button className="text-button" onClick={() => open('dayList', { from, to })}>
                  View data <Icon name="right" />
                </button>
              </div>
              <Bars
                key={kind + from + to}
                buckets={buckets}
                kind={kind}
                choose={choose}
                selected={point}
              />
              {kind !== 'Year' && period.length > 12 && (
                <small>Grouped in {Math.ceil(period.length / 12)}-day intervals by start date</small>
              )}
            </div>
            {controls}
          </div>
          <SelectedDay point={point} />
          <div className="category-ranking">
            <Ranked data={data} period={period} />
            <small>{windowLabel}</small>
            <Pair
              name="Paid bills within expenses"
              value={fmt(data.fixed)}
              onClick={() =>
                open('list', { from, to, type: 'expense', fixed: true, title: 'Paid bills' })
              }
            />
            <button className="text-button" onClick={() => setReport('Compare')}>
              Compare with {fmt(previous.expense)} last period <Icon name="right" />
            </button>
          </div>
        </div>
      ) : report === 'Priorities' ? (
        <>
          <PriorityDetail
            priority={priority}
            categorySelection={categorySelection}
            data={data}
            period={period}
          />
          <div className="priority-desktop">{matrix}</div>
        </>
      ) : report === 'Money flow' ? (
        <div className="analysis-layout">
          <div>
            <CashOverview data={data} />
            <h2>Cash movements</h2>
            {statement}
            <p>{fmt(data.debt)} is still owed. Borrowing increases cash and creates a debt.</p>
          </div>
          <div className="flow-visual">{flow}</div>
        </div>
      ) : (
        <div className="comparison-wrap">{comparison}</div>
      )}
    </div>
  )
}

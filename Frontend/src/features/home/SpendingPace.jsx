import { useState, useLayoutEffect, useRef, useId } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Empty, MonthControl } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { everydaySeries, plannedBy } from '../../domain/chartData.js'
import { dayOf, days, during, earlier, expenses, label, lastDay, sum } from '../../domain/model.js'

function tickLabel(paise, fmt) {
  const unit = paise >= 1e9 ? [1e9, 'Cr'] : paise >= 1e7 ? [1e7, 'L'] : paise >= 1e5 ? [1e5, 'k'] : null
  if (!unit) return fmt(paise)
  return '₹' + (paise / unit[0]).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + unit[1]
}

function Trace({ expanded, totals, count, limit }) {
  const { selectDay, date, today, month, open, fmt, prefs } = useApp()
  const plot = useRef(null)
  const [preview, hover] = useState(null)
  const [size, resize] = useState([640, 220])
  const id = useId()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => resize([e.contentRect.width, e.contentRect.height]))
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [])
  const [width, height] = size
  const compact = width < 490 && !expanded
  const last = days(month)
  const selected = Number(date.slice(-2))
  const active = preview || selected
  const highest = Math.max(100, limit || 0, totals[count])
  const step = 10 ** Math.floor(Math.log10(highest / 4))
  const max = Math.ceil(highest / step / 4) * step * 4
  const left = compact ? 6 : 60,
    right = width - 12,
    base = height - 26
  const x = (i) => left + (i * (right - left)) / last
  const y = (value) => base - (value * (base - 14)) / max
  const point = dayOf(month, active)
  const plan = plannedBy(limit, point)
  const path = totals.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')
  function at(e) {
    const box = plot.current.getBoundingClientRect()
    return Math.max(
      1,
      Math.min(count, Math.round(((e.clientX - box.left - left) * last) / (right - left)))
    )
  }
  function choose(i) {
    const day = dayOf(month, i)
    selectDay(day)
    hover(null)
    if (!expanded && (!prefs.showDay || matchMedia('(max-width:720px)').matches))
      open('review', { date: day })
  }
  const exact =
    label(point) +
    ' · ' +
    fmt(totals[active]) +
    ' so far' +
    (plan != null ? ' · ' + fmt(plan) + ' planned' : '')
  return (
    <div
      ref={plot}
      className={'trace' + (expanded ? ' expanded-plot' : '')}
      style={{ '--mx': x(active) + 'px', '--my': y(totals[active]) + 'px' }}
    >
      <svg
        width="100%"
        height="100%"
        aria-hidden="true"
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') hover(at(e))
        }}
        onPointerLeave={() => hover(null)}
        onClick={(e) => choose(at(e))}
      >
        <defs>
          <linearGradient id={id + 'line'}>
            <stop stopColor="var(--trace-start)" />
            <stop offset=".55" stopColor="var(--trace-middle)" />
            <stop offset="1" stopColor="var(--trace-end)" />
          </linearGradient>
          <pattern id={id + 'dots'} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.12" fill="var(--trace-dot)" opacity="var(--trace-dot-opacity)" />
          </pattern>
        </defs>
        {(compact ? [0, 2, 4] : [0, 1, 2, 3, 4]).map((i) => {
          const amount = (max * i) / 4
          return (
            <g key={i}>
              <line
                x1={left}
                x2={right}
                y1={y(amount)}
                y2={y(amount)}
                stroke="var(--trace-grid)"
                opacity={i ? 0.135 : 0.28}
                strokeDasharray={i ? '3 5' : undefined}
              />
              {!compact && (
                <text x={left - 7} y={y(amount) + 4} textAnchor="end">
                  {tickLabel(amount, fmt)}
                </text>
              )}
            </g>
          )
        })}
        {(width < 510 ? [1, 8, 15, 22, last] : [1, 5, 10, 15, 20, 25, last]).map((day) => (
          <text
            key={day}
            x={day === 1 ? left : x(day)}
            y={height - 5}
            textAnchor={day === 1 ? 'start' : day === last ? 'end' : 'middle'}
          >
            {day === 1 ? label(dayOf(month, 1)) : day}
          </text>
        ))}
        {limit != null && (
          <path
            d={'M' + left + ' ' + base + ' L' + right + ' ' + y(limit)}
            stroke="var(--trace-plan)"
            opacity=".82"
            strokeWidth="1.6"
            strokeDasharray="5 5"
          />
        )}
        <path
          className="dotfill"
          d={path + ' L' + x(count) + ' ' + base + ' H' + left + 'Z'}
          fill={'url(#' + id + 'dots)'}
        />
        <path
          d={path}
          fill="none"
          stroke={'url(#' + id + 'line)'}
          strokeWidth={compact ? 3 : 3.7}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="trace-line"
        />
        <line
          className="hair"
          x1={x(active)}
          x2={x(active)}
          y1={y(totals[active])}
          y2={base}
          stroke="var(--trace-hair)"
        />
        <circle
          className="marker"
          cx={x(active)}
          cy={y(totals[active])}
          r={compact ? 6 : 7}
          fill="var(--trace-marker)"
          stroke="var(--trace-marker-edge)"
          strokeWidth="3.5"
        />
      </svg>
      <input
        type="range"
        className="sr-only"
        aria-label="Select spending date"
        aria-valuetext={exact}
        min={1}
        max={count}
        value={selected}
        onChange={(e) => {
          hover(null)
          selectDay(dayOf(month, +e.target.value))
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            // Without this, the same key press lands on the dialog's close button.
            e.preventDefault()
            open('review', { date })
          }
          if (e.key === 'Home') selectDay(dayOf(month, 1))
          if (e.key === 'Escape' && !expanded) selectDay(earlier(today, lastDay(month)))
        }}
      />
      <span className={'trace-tip' + (preview ? ' show' : '')}>{exact}</span>
    </div>
  )
}

export function SpendingPace({ expanded = false }) {
  const { data, date, today, open, fmt, month, prefs, selectDay } = useApp()
  const count = +earlier(today, lastDay(month)).slice(-2)
  const totals = everydaySeries(data.rows, count)
  const limit = data.dailyLimit
  const index = Number(date.slice(-2))
  const plan = plannedBy(limit, date)
  const diff = plan - totals[index]
  const purchases = expenses(during(data.rows, date, date))
  const table = () => open('paceText', { from: month + '-01', to: earlier(today, lastDay(month)) })
  const review = () => open('review', { date })
  const view = () => open('paceDetail')
  const hidden = prefs.hidden
  const insight =
    plan == null
      ? 'Set a budget to see planned pace'
      : diff === 0
        ? 'On the planned pace'
        : fmt(Math.abs(diff)) + (diff > 0 ? ' below' : ' above') + ' the planned pace'
  return (
    <section className="pace-v2">
      <div className="pace-field">
        {expanded && (
          <div className="between">
            <span>Everyday spending</span>
            <MonthControl />
          </div>
        )}
        <div className="pace-stats">
          <button
            onClick={expanded ? table : view}
            aria-label={
              (expanded ? 'View daily data' : 'Expand spending pace') +
              ' · ' +
              fmt(data.everyday) +
              (limit == null
                ? ''
                : expanded
                  ? ' ' + fmt(limit) + ' plan'
                  : ' of ' + fmt(limit) + ' for everyday spending')
            }
          >
            <strong>{fmt(data.everyday)}</strong>
            {limit != null && (
              <span>
                {' '}
                {expanded ? fmt(limit) + ' plan' : 'of ' + fmt(limit)}
                <span className="desk-copy">{!expanded && ' for everyday spending'}</span>
              </span>
            )}
          </button>
          <div className="trace-legend">
            <span>Actual</span>
            {limit != null && <span>Plan</span>}
          </div>
        </div>
        {hidden ? (
          <Empty icon="lock">Amounts hidden</Empty>
        ) : (
          <Trace key={month} expanded={expanded} totals={totals} count={count} limit={limit} />
        )}
      </div>
      {!expanded ? (
        <>
          <div className="trace-actions">
            <small>Excludes {fmt(data.fixed)} in paid bills.</small>
            <button className="text-button" onClick={table}>
              <Icon name="list" />
              View data
            </button>
          </div>
          <div className="trace-actions">
            <button onClick={view} className="text-button">
              Expand pace
              <Icon name="out" />
            </button>
            <button className="text-button" onClick={review}>
              {label(date)} · {fmt(sum(purchases))} spent
              <Icon name="right" />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="between point-date">
            <h3>{label(date, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>
            <label>
              Change day{' '}
              <select aria-label="Change day" value={date} onChange={(e) => selectDay(e.target.value)}>
                {totals.slice(1).map((_, i) => (
                  <option key={i} value={dayOf(month, i + 1)}>
                    {label(dayOf(month, i + 1))}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="metric-grid">
            {[
              ['Spent that day', sum(purchases), review],
              ['Spent so far', totals[index], table],
              ['Plan to date', plan, table],
              [
                'Paid bills',
                data.fixed,
                () => open('list', { type: 'expense', fixed: true, title: 'Paid bills' }),
              ],
              ['Budget left', data.left, () => open('budgetDetail')],
              ['Cash balance', data.cash, () => open('cash')],
            ].map(([name, value, action]) => (
              <button key={name} onClick={action}>
                <small>{name}</small>
                <strong>{value == null ? 'Unset' : fmt(value)}</strong>
              </button>
            ))}
          </div>
          {!hidden && (
            <div className="insight-strip">
              <Icon name="chart" size={22} />
              <span>
                <strong>{insight}</strong>
                <small>Paid bills are excluded from this chart.</small>
              </span>
            </div>
          )}
          <div className="buttons">
            <button className="btn secondary" onClick={review}>
              View {purchases.length} {purchases.length === 1 ? 'expense' : 'expenses'}
            </button>
            <button className="btn primary" onClick={() => open('entry', { date })}>
              <Icon name="plus" />
              Add entry
            </button>
          </div>
          <button className="text-button" onClick={table}>
            <Icon name="list" />
            View daily data
          </button>
        </>
      )}
    </section>
  )
}

export function PaceDetail({ back }) {
  return (
    <Dialog title="Spending pace" wide back={back}>
      <SpendingPace expanded />
    </Dialog>
  )
}

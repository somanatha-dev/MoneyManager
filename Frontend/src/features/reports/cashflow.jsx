import { useState } from 'react'
import { flowLabels, flowTypes, useApp } from '../../app/context.js'
import { Empty, Pair } from '../../components/controls.jsx'

function openRange(open, title, from, to, filters = {}) {
  open('list', { title, from, to, ...filters })
}

export function Statement({ data, from, to }) {
  const { fmt, open } = useApp()
  return (
    <div className="statement">
      <Pair name="Opening cash" value={fmt(data.opening)} />
      {flowTypes.map((type) => (
        <Pair
          key={type}
          name={flowLabels[type]}
          value={fmt(data[type] * (['expense', 'invest', 'repay'].includes(type) ? -1 : 1), true)}
          onClick={data[type] ? () => openRange(open, flowLabels[type], from, to, { type }) : undefined}
        />
      ))}
      <Pair className="statement-total" name="Closing cash" value={fmt(data.cash)} />
      <Pair name="Debt outstanding" value={fmt(data.debt)} />
    </div>
  )
}

export function River({ data, from, to }) {
  const { fmt, open, prefs } = useApp()
  const [active, setActive] = useState(null)
  if (prefs.hidden) return <Statement data={data} from={from} to={to} />
  const incoming = [
    ['Opening cash', Math.max(0, data.opening)],
    ['Salary', data.salary, 'salary'],
    ['Other income', data.income, 'income'],
    ['Borrowed', data.borrow, 'borrow'],
    ['Cash shortfall', Math.max(0, -data.cash)],
  ].filter(([, value]) => value)
  const outgoing = [
    ['Opening shortfall', Math.max(0, -data.opening)],
    ['Expenses', data.expense, 'expense'],
    ['Invested', data.invest, 'invest'],
    ['Repaid', data.repay, 'repay'],
    ['Cash left', Math.max(0, data.cash)],
  ].filter(([, value]) => value)
  const total = incoming.reduce((result, [, value]) => result + value, 0)
  if (!total) return <Empty icon="flow">No cash movements in this period.</Empty>

  const bandColors = {
    expense: 'var(--flow-expense)',
    invest: 'var(--flow-invest)',
    repay: 'var(--flow-debt)',
    borrow: 'var(--flow-debt)',
  }
  return (
    <div className="river">
      <svg
        viewBox="0 0 720 310"
        role="group"
        aria-label="Cash movement diagram"
        className="river-diagram"
      >
        <text x="360" y="28" textAnchor="middle" className="river-total">
          {fmt(total)} allocated
        </text>
        {[incoming, outgoing].map((side, sideIndex) => {
          let used = 0
          return side.map(([name, value, type], index) => {
            const height = (value / total) * 170
            const x = sideIndex ? 538 : 182
            const centerY = 70 + used
            const edgeY = 58 + used + index * (side.length > 1 ? 62 / (side.length - 1) : 0)
            const middle = (360 + x) / 2
            const color = bandColors[type] || 'var(--accent)'
            const nameId = sideIndex + name
            used += height
            const activate = () => type && openRange(open, flowLabels[type], from, to, { type })
            return (
              <g
                key={nameId}
                role={type ? 'button' : undefined}
                tabIndex={type ? 0 : undefined}
                aria-label={name + ' ' + fmt(value)}
                className={type ? 'river-link' : undefined}
                onClick={type ? activate : undefined}
                onFocus={() => setActive(nameId)}
                onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(nameId)}
                onMouseLeave={() => setActive(null)}
                onKeyDown={(event) => {
                  if (type && ['Enter', ' '].includes(event.key)) {
                    event.preventDefault()
                    activate()
                  }
                }}
              >
                <path
                  d={
                    'M360 ' +
                    centerY +
                    ' C' +
                    middle +
                    ' ' +
                    centerY +
                    ' ' +
                    middle +
                    ' ' +
                    edgeY +
                    ' ' +
                    x +
                    ' ' +
                    edgeY +
                    ' v' +
                    height +
                    ' C' +
                    middle +
                    ' ' +
                    (edgeY + height) +
                    ' ' +
                    middle +
                    ' ' +
                    (centerY + height) +
                    ' 360 ' +
                    (centerY + height) +
                    'Z'
                  }
                  fill={color}
                  opacity={active === nameId ? '.56' : '.3'}
                />
                <rect x={x - 3} y={edgeY} width="6" rx="3" height={Math.max(4, height)} fill={color} />
                <text
                  x={x + (sideIndex ? 13 : -13)}
                  y={edgeY + height / 2 - 3}
                  textAnchor={sideIndex ? 'start' : 'end'}
                >
                  {name}
                </text>
                <text
                  x={x + (sideIndex ? 13 : -13)}
                  y={edgeY + height / 2 + 15}
                  textAnchor={sideIndex ? 'start' : 'end'}
                  className="river-amount"
                >
                  {fmt(value)}
                </text>
              </g>
            )
          })
        })}
        <rect x="357" y="70" width="6" rx="3" height="170" fill="var(--accent)" />
      </svg>
      <div className="river-small">
        <Statement data={data} from={from} to={to} />
      </div>
    </div>
  )
}

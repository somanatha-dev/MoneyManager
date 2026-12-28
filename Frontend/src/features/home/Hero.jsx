import { useApp } from '../../app/context.js'
import { AskButton, DockActions, MonthButton } from '../../components/PageHead.jsx'
import { Dial, DialCentre } from '../../components/charts/Dial.jsx'
import { nextPayday } from '../../domain/allowance.js'
import { billIcons } from '../../domain/bills.js'
import { dailyTotals, openLoans, planPerDay } from '../../domain/insights.js'
import { datePart, dayOf, days, label, lastDay } from '../../domain/model.js'

const weekday = (day) => label(day, { weekday: 'short', day: 'numeric', month: 'short' })

function centreText({ share, current, data, plan, pickedDay, spent, fmt, month }) {
  if (pickedDay) {
    const gap = spent - plan
    return {
      above: label(pickedDay, { weekday: 'long', day: 'numeric', month: 'short' }),
      figure: fmt(spent),
      below: !plan ? 'everyday spending' : gap > 0 ? fmt(gap) + ' over plan' : fmt(-gap) + ' under plan',
    }
  }
  if (!current)
    return {
      above: 'You spent',
      figure: fmt(data.expense),
      below: data.budget == null ? 'in ' + label(month, { month: 'long' }) : 'of your ' + fmt(data.budget) + ' limit',
    }
  if (!share) return { above: 'You’ve spent', figure: fmt(data.expense), below: 'so far this month' }
  if (share.free < 0)
    return {
      above: 'Over your limit by',
      figure: fmt(-share.free),
      below: `${share.left} ${share.left === 1 ? 'day' : 'days'} to go`,
    }
  return {
    above: 'You can spend',
    figure: fmt(share.daily),
    below: share.lastDayOnly ? 'on the last day' : 'a day until ' + (share.untilPayday ? 'payday' : label(share.last)),
  }
}

export function Hero({ share, current, first, picked, pick }) {
  const { db, data, items, month, today, prefs, fmt } = useApp()
  const plan = planPerDay(data, month)
  const totals = dailyTotals(data.rows, month, today)
  const pickedDay = picked == null ? null : dayOf(month, picked + 1)
  const text = centreText({
    ...{ share, current, data, plan, pickedDay, fmt, month },
    spent: totals[picked] || 0,
  })
  const payday = nextPayday(db, today)
  const inMonth = (day) => day > today && datePart(day) === month
  const marks = current
    ? [
        ...openLoans(db)
          .filter((loan) => loan.due && inMonth(loan.due))
          .map((loan) => ({ day: Number(loan.due.slice(-2)), icon: 'user' })),
        ...items
          .filter((item) => inMonth(item.due))
          .map((item) => ({ day: Number(item.due.slice(-2)), icon: billIcons[item.b.template] })),
      ].filter((mark, i, all) => all.findIndex((other) => other.day === mark.day) === i)
    : []

  return (
    <section className="hero home-hero" aria-label="This month at a glance">
      <div className="hero-top">
        <MonthButton className="hero-title" />
        <div className="page-actions">
          <AskButton className="dock-only" />
          {current && (
            <span className="hero-date rail-only">{label(today, { weekday: 'long', day: 'numeric' })}</span>
          )}
          <DockActions />
        </div>
      </div>
      <Dial
        {...{ month, marks, picked, plan }}
        name={first ? 'An empty month' : `${text.above} ${text.figure} ${text.below}`}
        spent={first ? [] : totals}
        count={days(month)}
        room={share?.daily}
        pick={first ? null : pick}
        hidden={prefs.hidden}
      >
        {first ? (
          <div className="dial-centre">
            <strong className="long">
              Your month
              <br />
              starts here
            </strong>
          </div>
        ) : (
          <DialCentre {...text} />
        )}
        <div className="dial-foot">
          {first ? (
            'Everything stays on this device'
          ) : current ? (
            <>
              <b>{payday ? 'Payday' : 'Month ends'}</b>
              {weekday(payday || lastDay(month))}
            </>
          ) : null}
        </div>
      </Dial>
    </section>
  )
}

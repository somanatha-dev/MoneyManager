import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { allowance, dayIsOver } from '../../domain/allowance.js'
import { datePart, dayOf, during, expenses } from '../../domain/model.js'
import { AskCard } from './AskCard.jsx'
import { Balances, HomeFoot, WelcomeBanner } from './extras.jsx'
import { DayCard } from './DayCard.jsx'
import { Hero } from './Hero.jsx'
import { DayPeek, FirstSteps, MoneyCard, OverLimit } from './money.jsx'
import { QuickAdd } from './QuickAdd.jsx'
import { TrendCard } from './TrendCard.jsx'
import { Upcoming } from './Upcoming.jsx'
import { WeekCard } from './WeekCard.jsx'

const isEmpty = (db) => !db.rows.length && !db.rates.length && !db.plans.length && !db.opening && !db.bills.length

export function Home() {
  const { db, month, today, time, prefs, assist, demo } = useApp()
  const [picked, pick] = useState(null)
  const [accepted, accept] = useState(false)
  const current = month === datePart(today)
  const share = current ? allowance(db, today, dayIsOver(db, today, time)) : null
  const first = current && isEmpty(db)
  const over = share?.free < 0 && !accepted
  const day = prefs.showDay && <DayCard />
  const pickedDay = picked == null ? null : dayOf(month, picked + 1)

  return (
    <>
      <div className="page-column">
        <Hero {...{ share, current, first, picked, pick }} />
        {!first && <TrendCard current={current} />}
      </div>
      <div className="page-column">
        {demo && !assist && !prefs.exploring && <WelcomeBanner />}
        <QuickAdd />
        {first ? (
          <FirstSteps />
        ) : pickedDay ? (
          <DayPeek day={pickedDay} rows={expenses(during(db.rows, pickedDay, pickedDay))} pick={pick} index={picked} />
        ) : over ? (
          <OverLimit share={share} accept={() => accept(true)} />
        ) : (
          <MoneyCard share={share} current={current} />
        )}
        {!first && (
          <>
            <Balances />
            {prefs.dayFirst && day}
            <Upcoming current={current} />
            {!prefs.dayFirst && day}
            {prefs.showInsights && <WeekCard />}
            <AskCard />
          </>
        )}
        <HomeFoot />
      </div>
    </>
  )
}

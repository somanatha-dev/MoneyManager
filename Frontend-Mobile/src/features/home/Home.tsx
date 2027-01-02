import { useState } from 'react'
import { Columns, Page } from '@/components/Page'
import { allowance, dayIsOver } from '@/domain/allowance.js'
import { datePart, dayOf, during, expenses } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useRelease } from '@/state/release'
import type { LedgerData } from '@/types'
import { isAsked } from '@/domain/counted.js'
import { CountCard } from '@/features/profile/Counted'
import { AddressCard } from '@/features/profile/NewAddress'
import { useLayout } from '@/theme/useLayout'
import { Balances, HomeFoot } from './extras'
import { DayCard } from './DayCard'
import { Hero } from './Hero'
import { DayPeek, FirstSteps, MoneyCard, OverLimit } from './money'
import { TrendCard } from './TrendCard'
import { Upcoming } from './Upcoming'
import { UpdateCard } from './UpdateCard'
import { WeekCard } from './WeekCard'

const isEmpty = (db: LedgerData) =>
  !db.rows.length && !db.rates.length && !db.plans.length && !db.opening && !db.bills.length

export function Home() {
  const { accounts, db, month, today, time, prefs, assist } = useApp()
  const { columns } = useLayout()
  const { newer } = useRelease()
  const [picked, pick] = useState<number | null>(null)
  const [accepted, accept] = useState(false)
  const current = month === datePart(today)
  const share = current ? allowance(db, today, dayIsOver(db, today, time)) : null
  const first = current && isEmpty(db)
  const over = !!share && share.free < 0 && !accepted
  const pickedDay = picked == null ? null : dayOf(month, picked + 1)

  const money = first ? (
    <FirstSteps />
  ) : pickedDay ? (
    <DayPeek day={pickedDay} rows={expenses(during(db.rows, pickedDay, pickedDay))} pick={pick} index={picked!} />
  ) : over ? (
    <OverLimit share={share} accept={() => accept(true)} />
  ) : (
    <MoneyCard share={share} current={current} />
  )
  const day = !first && prefs.showDay && { key: 'day', side: 'right' as const, node: <DayCard /> }
  return (
    <Page hero={<Hero {...{ share, current, first, picked, pick }}>{money}</Hero>}>
      <Columns
        parts={[
          !!accounts.me.moving && { key: 'address', side: 'both', node: <AddressCard /> },
          !!newer && { key: 'update', side: 'both', node: <UpdateCard release={newer} /> },
          // One question at a time, and none for somebody who has only just begun.
          !isAsked(prefs) &&
            !accounts.me.moving &&
            !newer &&
            !first && { key: 'count', side: 'both', node: <CountCard /> },
          prefs.dayFirst && day,
          !first && { key: 'due', side: 'left', node: <Upcoming current={current} /> },
          !prefs.dayFirst && day,
          !first && { key: 'balances', side: 'right', node: <Balances /> },
          !first &&
            current &&
            prefs.showInsights &&
            !!assist?.noticed && { key: 'noticed', side: 'right', node: assist.noticed },
          !first && { key: 'trend', side: 'left', node: <TrendCard /> },
          !first && columns === 2 && prefs.showInsights && { key: 'week', side: 'right', node: <WeekCard /> },
        ]}
      />
      <HomeFoot />
    </Page>
  )
}

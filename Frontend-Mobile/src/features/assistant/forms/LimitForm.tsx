import { useState } from 'react'
import { View } from 'react-native'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { planCommand } from '@/domain/commands.js'
import { budgetPlan } from '@/domain/forecast.js'
import { effective, label, money, parseAmount, toInput } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { Amount, Figure } from '../parts'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

const toTen = (paise: number) => Math.round(paise / 100) * 100

/** Next month's limit, beside the one that counts now. */
export function LimitForm({ proposal }: { proposal: ProposalOf<'budget'> }) {
  const { db, today } = useApp()
  const form = useConfirm(proposal)
  const plan = budgetPlan(db, today)
  const { draft } = proposal
  const [limit, setLimit] = useState(toInput(draft.budget ?? plan.budget))
  const [reserve, setReserve] = useState(toInput((draft.fixed ?? plan.fixed) || null))
  const total = parseAmount(limit)
  const kept = reserve ? parseAmount(reserve) : 0
  const everyday = total != null && kept != null ? total - kept : null
  const gap = plan.salary && total != null ? plan.salary - total - plan.saving : null
  const change = (set: (value: string) => void) => (value: string) => {
    set(value)
    form.warn('')
  }
  return (
    <Sheet
      title="Next month’s limit"
      footer={
        <Confirm
          form={form}
          label="Save limit"
          save={() => {
            if (total == null || kept == null) throw Error('Enter the limit, and what to keep for bills.')
            if (kept > total) throw Error('What you keep for bills has to fit into the limit.')
            const { fixedDay = null } = effective(db.plans, plan.month)
            const body = { plan: { since: plan.month, budget: total, fixed: kept, fixedDay } }
            const month = label(plan.month + '-01', { month: 'long' })
            return [body, `Your limit from ${month} is ${money(total)}.`, planCommand(body)]
          }}
        />
      }
    >
      <Form>
        <View>
          <Figure label="Limit now" value={plan.current.budget} />
          <Figure label="Kept for bills now" value={plan.current.fixed} />
        </View>
        <Text kind="headingSmall" accessibilityRole="header">
          {'From ' + label(plan.month + '-01', { month: 'long', year: 'numeric' })}
        </Text>
        <Amount label="New limit" value={limit} change={change(setLimit)} />
        <Amount label="Kept for bills, inside the limit" placeholder="0" value={reserve} change={change(setReserve)} />
        <View>
          <Figure label="Bills scheduled that month" value={plan.bills.total} />
          {everyday != null && <Figure label="Left for everyday spending" value={everyday} />}
          {!!everyday && everyday > 0 && <Figure label="That is, for each day" value={toTen(everyday / plan.length)} />}
          {plan.usual != null && <Figure label="You usually spend, each day" value={toTen(plan.usual)} />}
          {plan.salary ? (
            <>
              <Figure label="Expected salary" value={plan.salary} />
              {plan.saving > 0 && <Figure label="Parts for your goals" value={plan.saving} />}
              {gap != null && (
                <Figure label={gap < 0 ? 'Missing from your salary' : 'Left from your salary'} value={Math.abs(gap)} />
              )}
            </>
          ) : (
            <Text kind="sub">No salary is planned, so what is left of it is not shown.</Text>
          )}
        </View>
      </Form>
    </Sheet>
  )
}

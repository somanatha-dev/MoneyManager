import { useState } from 'react'
import { View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { DayField, Field, FieldRow, Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { planCommand } from '@/domain/commands.js'
import { planMonth } from '@/domain/describe.js'
import { effective, label, money, parseAmount } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useConnected } from '../connected'
import { Amount, Figure } from '../parts'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

/** A starting plan from a sentence. Whatever stays empty is not changed. */
export function SetupForm({ proposal }: { proposal: ProposalOf<'setup'> }) {
  const { db, today } = useApp()
  const { panel } = useConnected()
  const form = useConfirm(proposal)
  const { saving = '', salary: pay = '', payday = '', limit: most = '', reserve: kept = '' } = proposal.draft
  const [fields, setFields] = useState({ salary: pay, payday, limit: most, reserve: kept })
  const month = planMonth(db, today)
  const rate = effective(db.rates, month)
  const plan = effective(db.plans, month)
  const change = (key: keyof typeof fields) => (value: string) => {
    setFields({ ...fields, [key]: value })
    form.warn('')
  }
  const number = (key: keyof typeof fields) => (fields[key] ? parseAmount(fields[key]) : null)
  const [salary, limit, reserve] = [number('salary'), number('limit'), number('reserve')]
  const wish = saving ? parseAmount(saving) || 0 : 0
  const left = salary && limit ? salary - limit : null
  function prepare(): ReturnType<Parameters<typeof form.confirm>[0]> {
    const wrong = (['salary', 'limit', 'reserve'] as const).some((key) => fields[key] && number(key) == null)
    const day = fields.payday ? Number(fields.payday) : rate.payday || 1
    if (wrong || !Number.isInteger(day) || day < 1 || day > 31)
      throw Error('Check the amounts and the day of your salary.')
    if (salary == null && limit == null && reserve == null) throw Error('Fill in at least one amount.')
    if (reserve != null && limit == null && plan.budget == null)
      throw Error('Enter a limit too, because what you keep for bills is a part of it.')
    const budget = limit ?? plan.budget ?? null
    const fixed = reserve ?? plan.fixed ?? 0
    if (budget != null && fixed > budget) throw Error('What you keep for bills has to fit into the limit.')
    const body = {
      ...(salary != null && { rate: { since: month, salary, payday: day } }),
      ...((limit != null || reserve != null) && {
        plan: { since: month, budget, fixed, fixedDay: plan.fixedDay ?? null },
      }),
    }
    return [body, `Your plan from ${label(month + '-01', { month: 'long' })} is saved.`, planCommand(body)]
  }
  return (
    <Sheet title="Your starting plan" footer={<Confirm form={form} label="Save plan" save={prepare} />}>
      <Form>
        <Text color="muted">
          {`From ${label(month + '-01', { month: 'long', year: 'numeric' })}. Empty fields stay as they are. This does not record a salary, a payment or your cash.`}
        </Text>
        <FieldRow>
          <Amount label="Monthly salary" value={fields.salary} change={change('salary')} />
          <Field label="Payday" style={{ flex: 1 }}>
            <DayField
              label="Payday"
              placeholder={String(rate.payday || 1)}
              value={fields.payday}
              change={change('payday')}
            />
          </Field>
        </FieldRow>
        <Amount label="Spending limit for a month" value={fields.limit} change={change('limit')} />
        <Amount label="Kept for bills, inside the limit" value={fields.reserve} change={change('reserve')} />
        {left != null && (
          <View>
            <Figure label="Left from your salary" value={left} />
            {wish > 0 && <Figure label="You want to save" value={wish} />}
          </View>
        )}
        {left != null && left < wish && (
          <Text color="muted">
            {`That is ${money(wish - left)} less than you want to save. A lower limit would make room for it.`}
          </Text>
        )}
        {wish > 0 && (
          <TextButton
            onPress={() =>
              panel({ view: 'proposal', proposal: { kind: 'goal', draft: { name: '', target: null, monthly: wish } } })
            }
          >
            Make a savings goal
          </TextButton>
        )}
      </Form>
    </Sheet>
  )
}

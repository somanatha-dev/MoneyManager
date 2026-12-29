import { useState } from 'react'
import { Field, Form, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { cadence } from '@/domain/bills.js'
import { addBillsCommand } from '@/domain/commands.js'
import { billsFrom, likeBill, type BillDraft } from '@/domain/describe.js'
import { parseAmount, toInput } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { Amount } from '../parts'
import { ScheduleRows } from '../ScheduleRows'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

const rhythms = [1, 2, 3, 6, 12, 0].map((months) => ({ value: String(months), title: cadence(months) }))

/** Asks only for what the sentence did not say. */
function Missing({ b, edit }: { b: BillDraft; edit: (patch: Partial<BillDraft>) => void }) {
  const [value, setValue] = useState(toInput(b.amount))
  const { unsaid = [] } = b
  return (
    <>
      {unsaid.includes('amount') && (
        <Amount
          label={b.variable ? 'Expected amount, if you know it' : 'Amount'}
          value={value}
          change={(raw) => {
            setValue(raw)
            edit({ amount: parseAmount(raw) || null })
          }}
        />
      )}
      {unsaid.includes('interval') && b.interval !== null && (
        <Field label="How often" hint="The sentence did not say.">
          <Select
            label="How often"
            value={String(b.interval)}
            options={rhythms}
            change={(months) => edit({ interval: Number(months) })}
          />
        </Field>
      )}
    </>
  )
}

export function BillsForm({ proposal }: { proposal: ProposalOf<'bills'> }) {
  const { db } = useApp()
  const form = useConfirm(proposal)
  const [rows, setRows] = useState(proposal.draft.bills)
  return (
    <Sheet
      title="Check these bills"
      footer={
        <Confirm
          form={form}
          label={rows.length > 1 ? `Schedule ${rows.length} bills` : 'Schedule bill'}
          save={() => {
            const bills = billsFrom(rows, db)
            const message = bills.length === 1 ? `${bills[0].name} scheduled.` : `${bills.length} bills scheduled.`
            return [{ bills }, message, addBillsCommand(bills)]
          }}
        />
      }
    >
      <Form>
        <ScheduleRows
          rows={rows}
          known={(b) => likeBill(b, db)}
          set={(next) => {
            setRows(next)
            form.warn('')
          }}
        >
          {(b, edit) => <Missing b={b} edit={edit} />}
        </ScheduleRows>
        {!rows.length && <Text color="muted">No bills left. Go back and edit the sentence.</Text>}
      </Form>
    </Sheet>
  )
}

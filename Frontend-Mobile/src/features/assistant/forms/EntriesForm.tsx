import { useState } from 'react'
import { View } from 'react-native'
import { Checkbox } from '@/components/controls'
import { Field, Form, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { addEntriesCommand } from '@/domain/commands.js'
import { entriesFrom, linkable, matchBill, sameAs, type EntryDraft } from '@/domain/describe.js'
import { openLoans } from '@/domain/insights.js'
import { money, names, parseAmount, sum } from '@/domain/model.js'
import { toRemember } from '@/domain/suggest.js'
import { useApp } from '@/state/app'
import type { EntryType } from '@/types'
import { EntryRows, type EditEntry } from '../EntryRows'
import { Figure } from '../parts'
import { Remember } from '../Remember'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

const types = Object.entries(names).map(([value, title]) => ({ value, title }))

function Loans({ value = '', change }: { value?: string; change: (loan: string) => void }) {
  const loans = openLoans(useApp().db)
  if (!loans.length) return <Text kind="small">There is no open loan. Record the borrowed money first.</Text>
  return (
    <Field label="Loan you paid back">
      <Select
        label="Loan you paid back"
        value={value}
        options={loans.map((loan) => ({ value: loan.id, title: loan.note, text: money(loan.rest) + ' left' }))}
        change={change}
      />
    </Field>
  )
}

/** What only one kind of entry needs, and whether the same one is there already. */
function More({ row, edit }: { row: EntryDraft; edit: EditEntry }) {
  const { db, today } = useApp()
  const linked = row.link || linkable(row, db, matchBill(row, db, today)).length > 0
  const [twin] = linked ? [] : sameAs(row, db.rows)
  const pattern = row.type === 'expense' && !row.source && toRemember(db, row.note, row.cat)
  return (
    <>
      {row.type === 'repay' && <Loans value={row.loan} change={(loan) => edit({ loan })} />}
      {pattern && <Remember pattern={pattern} cat={row.cat} />}
      {twin && (
        <Checkbox on={!!row.createNew} change={(createNew) => edit({ createNew })}>
          {`${twin.note || 'The same entry'}, ${money(twin.amount)}, is already saved for this day. I paid twice.`}
        </Checkbox>
      )}
    </>
  )
}

function Totals({ rows }: { rows: EntryDraft[] }) {
  const add = (...kinds: EntryType[]) =>
    sum(
      rows
        .filter((row) => kinds.includes(row.type))
        .map((row) => ({ amount: row.existingId ? 0 : parseAmount(row.raw) || 0 }))
    )
  const spent = add('expense')
  const received = add('income', 'salary', 'borrow')
  const moved = add('invest', 'repay')
  return (
    <View>
      {(spent > 0 || !received) && <Figure label="Expenses" value={spent} />}
      {received > 0 && <Figure label="Money in" value={received} />}
      {moved > 0 && <Figure label="Moved or paid back" value={moved} />}
    </View>
  )
}

export function EntriesForm({ proposal }: { proposal: ProposalOf<'entries'> }) {
  const { db, today, time } = useApp()
  const form = useConfirm(proposal)
  const [rows, setRows] = useState<EntryDraft[]>(() =>
    proposal.draft.rows.map(({ id, ...row }) => ({ ...row, key: id || row.key }))
  )
  return (
    <Sheet
      title="Check these entries"
      footer={
        <Confirm
          form={form}
          label={rows.length === 1 ? 'Save entry' : `Save ${rows.length || ''} entries`.replace('  ', ' ')}
          save={() => {
            const entries = entriesFrom(rows, db, today, time)
            const total = money(sum(entries))
            const message = entries.length === 1 ? `Saved, ${total}.` : `${entries.length} entries saved, ${total}.`
            return [{ entries }, message, addEntriesCommand(entries)]
          }}
        />
      }
    >
      <Form>
        <EntryRows
          {...{ rows, today, types }}
          level="How necessary"
          look={(row) => {
            const item = matchBill(row, db, today)
            return { item, found: linkable(row, db, item) }
          }}
          set={(next) => {
            setRows(next)
            form.warn('')
          }}
        >
          {(row, edit) => <More row={row} edit={edit} />}
        </EntryRows>
        {rows.length > 0 && <Totals rows={rows} />}
      </Form>
    </Sheet>
  )
}

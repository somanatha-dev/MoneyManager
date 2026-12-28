import { useState } from 'react'
import { DateField, Field, FieldRow, Input, Select } from '@/components/fields'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import { levels, money, parseAmount, sum, toInput } from '@/domain/model.js'
import { Amount, Box, Figure } from './parts'
import { candidates, matchBill, matches, today } from './sample.js'
import type { DraftEntry } from './types'
import { usePreview } from './usePreview'

type RowsProps = { rows: DraftEntry[]; set: (rows: DraftEntry[]) => void }
type Edit = (patch: Partial<DraftEntry>) => void

const types = [
  { value: 'expense', title: 'Expense' },
  { value: 'salary', title: 'Salary' },
  { value: 'income', title: 'Other income' },
]

/** The lines of a sample receipt. Their total becomes the amount of the entry. */
function Receipt({ row, change }: { row: DraftEntry; change: Edit }) {
  const [lines, setLines] = useState(['200', '150'])
  const total = (list: string[]) => list.reduce((all, text) => all + (parseAmount(text) || 0), 0)
  function edit(index: number, text: string) {
    const next = lines.map((line, i) => (i === index ? text : line))
    setLines(next)
    change({ raw: toInput(total(next)) })
  }
  return (
    <Box>
      <Field label="Shop">
        <Input label="Shop" value={row.note} change={(note) => change({ note })} />
      </Field>
      <FieldRow>
        {['Vegetables', 'Rice'].map((name, i) => (
          <Amount key={name} label={name} value={lines[i]} change={(text) => edit(i, text)} />
        ))}
      </FieldRow>
      <Text kind="small">
        {`Items add up to ${money(total(lines))}${total(lines) === parseAmount(row.raw) ? '' : '. Check the receipt total.'}`}
      </Text>
    </Box>
  )
}

/** What an expense was for, and whether it pays a bill that is waiting. */
function ExpenseFields({ row, edit }: { row: DraftEntry; edit: Edit }) {
  const { db } = usePreview()
  const item = matchBill(row, db)
  const found = candidates(row, db, item)
  return (
    <>
      {item && (
        <Field label={`Matches ${item.b.name}, due ${fullDate(item.due)}`}>
          <Select
            label={'Payment for ' + item.b.name}
            value={row.link == null ? '' : row.link ? 'link' : 'separate'}
            options={[
              { value: 'link', title: 'Link this payment' },
              { value: 'separate', title: 'Separate expense' },
            ]}
            change={(value) => edit({ link: value === 'link' })}
          />
        </Field>
      )}
      {found.length > 0 && (
        <Field label="Same date and amount as">
          <Select
            label="Possible duplicate"
            empty="Review possible duplicate"
            value={row.existingId || (row.createNew ? 'create' : '')}
            options={[
              ...found.map((other) => ({
                value: other.id,
                title: `Link ${other.note || other.time}, ${money(other.amount)}`,
              })),
              { value: 'create', title: 'Add a different payment' },
            ]}
            change={(value) => edit(value === 'create' ? { createNew: true } : { existingId: value })}
          />
        </Field>
      )}
      {row.existingId ? (
        <Text kind="small">Keep the original category and priority. No additional expense.</Text>
      ) : (
        <FieldRow>
          <Field label="Category" style={{ flex: 1 }}>
            <Select
              label="Category"
              empty={item && row.link ? 'Bill category' : 'Choose'}
              value={row.cat}
              options={db.cats.filter((cat) => !cat.archived).map((cat) => ({ value: cat.id, title: cat.name }))}
              change={(cat) => edit({ cat })}
            />
          </Field>
          <Field label="Priority" style={{ flex: 1 }}>
            <Select
              label="Priority"
              value={row.level}
              options={levels.map((title, i) => ({ value: String(i), title }))}
              change={(level) => edit({ level })}
            />
          </Field>
        </FieldRow>
      )}
    </>
  )
}

function EntryBox({ row, title, edit, remove }: { row: DraftEntry; title: string; edit: Edit; remove: () => void }) {
  const { db } = usePreview()
  const linked = candidates(row, db, matchBill(row, db)).length > 0
  const similar = linked ? [] : matches(row, db.rows)
  const paid =
    row.type === 'salary' &&
    db.rows.some((other) => other.type === 'salary' && other.date.slice(0, 7) === row.date.slice(0, 7))
  return (
    <Box title={title} remove={remove}>
      <Field label="Description">
        <Input label="Description" maxLength={100} value={row.note} change={(note) => edit({ note, link: null })} />
      </Field>
      <FieldRow>
        <Field label="Type" style={{ flex: 1 }}>
          <Select
            label="Type"
            value={row.type}
            options={types}
            change={(type) => edit({ type: type as DraftEntry['type'], link: null })}
          />
        </Field>
        <Amount label="Amount" value={row.raw} change={(raw) => edit({ raw })} />
      </FieldRow>
      <Field label="Date">
        <DateField label="Date" value={row.date} max={today} change={(date) => edit({ date })} />
      </Field>
      {row.type === 'expense' && <ExpenseFields row={row} edit={edit} />}
      {similar.length > 0 && (
        <Text kind="small">
          {`Already recorded: ${similar.map((other) => other.note || other.type).join(', ')}. Check for duplicates.`}
        </Text>
      )}
      {paid && <Text kind="small">Salary is already recorded this month. Edit that entry or remove this one.</Text>}
    </Box>
  )
}

export function EntryRows({ rows, set, receipt }: RowsProps & { receipt: boolean }) {
  const change = (key: string, patch: Partial<DraftEntry>) =>
    set(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const amounts = rows.map((row) => ({ type: row.type, amount: row.existingId ? 0 : parseAmount(row.raw) || 0 }))
  return (
    <>
      {receipt && rows[0] && <Receipt row={rows[0]} change={(patch) => change(rows[0].key, patch)} />}
      {rows.map((row, i) => (
        <EntryBox
          key={row.key}
          row={row}
          title={'Entry ' + (i + 1)}
          edit={(patch) => change(row.key, { existingId: null, createNew: false, ...patch })}
          remove={() => set(rows.filter((other) => other !== row))}
        />
      ))}
      {!rows.length && <Text color="muted">No rows left. Go back and edit the sentence.</Text>}
      <Figure label="New expenses" value={sum(amounts.filter((row) => row.type === 'expense'))} />
      <Figure label="Income" value={sum(amounts.filter((row) => row.type !== 'expense'))} />
    </>
  )
}

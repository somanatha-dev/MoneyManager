import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { DateField, Field, FieldRow, Input, Select } from '@/components/fields'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import type { EntryDraft } from '@/domain/describe.js'
import { levels, money } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Option } from '@/state/sheets'
import type { BillItem, EntryType, Row } from '@/types'
import { Amount, Box } from './parts'

export type EditEntry = (patch: Partial<EntryDraft>) => void

/** The categories that can be chosen. An archived one only while it is already chosen. */
export function useCategoryOptions() {
  const { db } = useApp()
  return (chosen?: string): Option[] =>
    db.cats.filter((cat) => !cat.archived || cat.id === chosen).map((cat) => ({ value: cat.id, title: cat.name }))
}

function BillLink({ row, item, edit }: { row: EntryDraft; item: BillItem; edit: EditEntry }) {
  return (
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
  )
}

function KnownPayment({ row, found, edit }: { row: EntryDraft; found: Row[]; edit: EditEntry }) {
  return (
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
  )
}

/** What an entry is probably about: the bill it pays, payments already saved for that bill, and what else to say. */
type Look = { item?: BillItem; found?: Row[]; note?: string }
type RowsProps = {
  rows: EntryDraft[]
  set: (rows: EntryDraft[]) => void
  look: (row: EntryDraft) => Look
  today: string
  types: Option[]
  /** What the choice of a level is called. */
  level: string
  /** More to choose for one entry. */
  children?: (row: EntryDraft, edit: EditEntry) => ReactNode
}

function EntryBox({
  row,
  title,
  edit,
  remove,
  look,
  today,
  types,
  level,
  children,
}: Omit<RowsProps, 'rows' | 'set'> & { row: EntryDraft; title: string; edit: EditEntry; remove: () => void }) {
  const categories = useCategoryOptions()
  const { item, found = [], note } = look(row)
  const who = row.type === 'borrow' ? 'Who lent it' : 'Description'
  return (
    <Box title={title} remove={remove}>
      <Field label={who}>
        <Input
          label={who}
          maxLength={100}
          value={row.note}
          change={(text) => edit({ note: text, link: null, source: '' })}
        />
      </Field>
      <FieldRow>
        <Field label="Type" style={styles.fill}>
          <Select
            label="Type"
            value={row.type}
            options={types}
            change={(type) => edit({ type: type as EntryType, link: null })}
          />
        </Field>
        <Amount label="Amount" value={row.raw} change={(raw) => edit({ raw })} />
      </FieldRow>
      <Field label="Date">
        <DateField label="Date" value={row.date} max={today} change={(date) => edit({ date })} />
      </Field>
      {item && <BillLink {...{ row, item, edit }} />}
      {found.length > 0 && <KnownPayment {...{ row, found, edit }} />}
      {row.type === 'expense' &&
        (row.existingId ? (
          <Text kind="small">Keep the original category and priority. No additional expense.</Text>
        ) : (
          <FieldRow>
            <Field label="Category" hint={(row.cat && row.source) || undefined} style={styles.fill}>
              <Select
                label="Category"
                empty={item && row.link ? 'Bill category' : 'Choose'}
                value={row.cat}
                options={categories(row.cat)}
                change={(cat) => edit({ cat, source: '' })}
              />
            </Field>
            <Field label={level} style={styles.fill}>
              <Select
                label={level}
                value={String(row.level)}
                options={levels.map((name, i) => ({ value: String(i), title: name }))}
                change={(value) => edit({ level: value })}
              />
            </Field>
          </FieldRow>
        ))}
      {children?.(row, edit)}
      {note && <Text kind="small">{note}</Text>}
    </Box>
  )
}

/** Entries read from a sentence, to check before they are saved. */
export function EntryRows({ rows, set, ...shared }: RowsProps) {
  if (!rows.length) return <Text color="muted">No rows left. Go back and edit the sentence.</Text>
  return rows.map((row, i) => (
    <EntryBox
      key={row.key}
      {...shared}
      row={row}
      title={'Entry ' + (i + 1)}
      // Whatever changes about an entry, the choices below it have to be made again.
      edit={(patch) =>
        set(rows.map((other) => (other === row ? { ...row, existingId: null, createNew: false, ...patch } : other)))
      }
      remove={() => set(rows.filter((other) => other !== row))}
    />
  ))
}

const styles = StyleSheet.create({ fill: { flex: 1, minWidth: 0 } })

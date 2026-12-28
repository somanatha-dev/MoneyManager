import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Fold } from '@/components/Fold'
import { AmountInput, Field, FindField, Form, Message } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { allowance, dayIsOver } from '@/domain/allowance.js'
import { fullDate, likelyMatches, recordBill } from '@/domain/bills.js'
import { billCommand } from '@/domain/commands.js'
import { datePart, label, parseAmount, toInput } from '@/domain/model.js'
import { attempt } from '@/lib/attempt'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import type { Bill, BillItem, LedgerData, Row } from '@/types'
import { BillChoices, BillHead, DayStepper } from './parts'

const shown = 30

function describe(db: LedgerData, row: Row, fmt: (paise: number) => string) {
  const name = row.note || db.cats.find((cat) => cat.id === row.cat)?.name
  return [name, fullDate(row.date), fmt(row.amount)].filter(Boolean).join(', ')
}

/** Use an expense that is already in the ledger instead of adding a second one. */
function LinkExisting({ matches, id, pick }: { matches: Row[]; id: string; pick: (id: string) => void }) {
  const { db, fmt } = useApp()
  const c = useColors()
  const [search, setSearch] = useState('')
  const rows = db.rows
    .filter((row) => row.type === 'expense' && !row.bill)
    .filter((row) =>
      `${describe(db, row, fmt)} ${row.date} ${row.amount / 100}`.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => Number(matches.includes(b)) - Number(matches.includes(a)) || b.date.localeCompare(a.date))
  return (
    <>
      <Text color="muted">It keeps its date, amount and category, and counts as a bill from now on.</Text>
      <FindField label="Name, date or amount" value={search} change={setSearch} />
      <View>
        {rows.slice(0, shown).map((row) => {
          const on = row.id === id
          return (
            <Press
              key={row.id}
              label={describe(db, row, fmt)}
              selected={on}
              shrink={1}
              haptic="select"
              onPress={() => pick(row.id)}
              style={[styles.choice, on && { backgroundColor: c.accentSoft }]}
            >
              <Text style={[styles.fill, on && { color: c.accentText }]}>{describe(db, row, fmt)}</Text>
              {on && <Icon name="check" color={c.accentText} />}
            </Press>
          )
        })}
        {!rows.length && (
          <Text color="muted" center>
            Nothing to link.
          </Text>
        )}
        {rows.length > shown && <Text kind="sub">Search to find older ones.</Text>}
      </View>
    </>
  )
}

export function Payment({ b, item, onPaid }: SheetOptions['payment']) {
  const { db, items, time, today, save, close, error, fmt } = useApp()
  const { back } = useSlot()
  const [value, setValue] = useState(toInput(item.amount ?? b.amount))
  const [date, setDate] = useState(today)
  const [fields, setFields] = useState<Pick<Bill, 'cat' | 'level'>>({ cat: b.cat, level: b.level })
  const [linking, setLinking] = useState(false)
  const [linkId, setLinkId] = useState('')
  const [separate, setSeparate] = useState(false)
  const [message, setMessage] = useState('')
  const amount = parseAmount(value)
  const refill = b.interval === null
  const due = item as BillItem
  const next = items.find((other) => other.b.id === b.id && other.original > due.original)
  const matches = likelyMatches(db, due, amount, date)
  const share = allowance(db, today, dayIsOver(db, today, time))
  const planned =
    share && share.free >= 0 && amount === item.amount && share.bills.some((other) => other.key === item.key)

  function clear() {
    setMessage('')
    setSeparate(false)
  }
  function submit() {
    if (linking && !linkId) return setMessage('Choose the expense first.')
    if (!linking && !amount) return setMessage('Enter what you paid.')
    if (!linking && matches.length && !separate) return setSeparate(true)
    const details = { ...fields, time, date, amount: amount as number }
    const { next: saved, text } = attempt(() => recordBill(db, due, details, today, linking ? linkId : undefined))
    if (!saved) return setMessage(text!)
    const row = saved.rows.at(-1)!
    const command = billCommand(b, 'payments', {
      original: due.original || undefined,
      ...(linking
        ? { existingEntryId: linkId }
        : {
            ...details,
            id: row.id,
            cat: row.cat,
            newCategory: saved.cats.find((cat) => !db.cats.includes(cat)),
            separate: true,
          }),
    })
    if (!save(saved, b.name + (linking ? ' linked.' : refill ? ' refill recorded.' : ' marked as paid.'), command))
      return
    close(back ? 99 : 1)
    onPaid?.()
  }
  const action = linking
    ? 'Link this expense'
    : separate
      ? 'Save a separate payment'
      : refill
        ? 'Record the refill'
        : amount
          ? `Mark ${fmt(amount)} as paid`
          : 'Mark as paid'

  return (
    <Sheet
      title={(refill ? 'Record a refill of ' : 'Mark as paid: ') + b.name}
      header={
        <BillHead
          b={b}
          text={item.due ? 'Due ' + label(item.due, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Refill'}
        />
      }
      footer={
        <>
          <Message>{message || error}</Message>
          <Button tone="primary" size="large" icon="check" disabled={linking && !linkId} onPress={submit}>
            {action}
          </Button>
          <TextButton
            style={styles.centred}
            onPress={() => {
              setLinking(!linking)
              clear()
            }}
          >
            {linking ? 'Back to payment' : 'I already added this expense'}
          </TextButton>
        </>
      }
    >
      <Form>
        {linking ? (
          <LinkExisting matches={matches} id={linkId} pick={setLinkId} />
        ) : (
          <>
            <Field
              label="Amount paid"
              hint={item.estimate || refill ? 'Check the real cost before you save.' : undefined}
            >
              <AmountInput
                label="Amount paid"
                big
                autoFocus={!amount}
                value={value}
                change={(text) => {
                  setValue(text)
                  clear()
                }}
              />
            </Field>
            <DayStepper
              label="Paid on"
              day={date}
              max={today}
              change={(day) => {
                setDate(day)
                clear()
              }}
            />
            <Fold title="Category">
              <BillChoices b={{ ...b, ...fields }} change={(patch) => setFields((old) => ({ ...old, ...patch }))} />
            </Fold>
            {planned && datePart(date) === datePart(today) && (
              <Text color="muted">Your {fmt(share.daily)} a day stays the same. This money was already set aside.</Text>
            )}
            {next && <Text color="muted">The next one is due {fullDate(next.due)}.</Text>}
            {matches.length > 0 && (
              <Message tone="warn">
                {`This may already be recorded: ${describe(db, matches[0], fmt)}. Link it, or save a separate payment.`}
              </Message>
            )}
          </>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centred: { alignSelf: 'center' },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: -12,
    borderRadius: 18,
  },
})

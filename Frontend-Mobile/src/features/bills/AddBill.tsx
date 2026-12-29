import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { AmountInput, Field, Form, Input, Message } from '@/components/fields'
import { Button, Chip, Chips } from '@/components/buttons'
import { Checkbox } from '@/components/controls'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { templateFor } from '@/domain/billCards.js'
import { billIcons, rule, slot, templates, validDate } from '@/domain/bills.js'
import { addBillCommand } from '@/domain/commands.js'
import { advance, datePart, dayOf, label, parseAmount, shift, toInput } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import type { Bill, LedgerData, Row } from '@/types'
import { BillDue } from './BillDue'
import { BillHead, DayStepper, MoreOptions, RepeatField } from './parts'

/** The next bill after a payment that is already in the ledger. */
function fromEntry(row: Row, db: LedgerData): Bill {
  const day = Number(row.date.slice(-2))
  const name = row.note || db.cats.find((cat) => cat.id === row.cat)?.name || ''
  return {
    ...rule(),
    name,
    amount: row.amount,
    level: row.level ?? 1,
    cat: row.cat,
    start: dayOf(advance(datePart(row.date), 1), day),
    anchor: day,
  }
}

export function AddBill({ row, draft, onReview, fromEntry: paying }: SheetOptions['addBill']) {
  const { assist, db, today, save, close, error, items } = useApp()
  const { line } = useColors()
  const [b, setBill] = useState<Bill>(() => draft || (row ? fromEntry(row, db) : { ...rule(), start: shift(today, 1) }))
  const [value, setValue] = useState(toInput(b.amount))
  const [message, setMessage] = useState('')
  const refill = b.interval === null
  const describe = !draft && !row && assist?.describeBills
  const change = (patch: Partial<Bill>) => {
    setBill((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  // The template follows the name, and brings its usual rhythm with it.
  function rename(name: string) {
    const template = templateFor(name)
    if (template === b.template || row || draft) return change({ name, template })
    const { interval, variable } = rule(template)
    change({ name, template, interval, variable })
  }
  const dates = refill ? [] : [0, 1, 2].map((i) => slot(b, i)).filter((day): day is string => !!day)

  function submit() {
    const amount = parseAmount(value)
    if (!b.name.trim()) return setMessage('Give the bill a name.')
    if (!refill && (!dates.length || !validDate(b.start))) return setMessage('Check the first day and the last day.')
    if (value ? !amount : !b.variable) return setMessage('Enter the amount, or say that it changes each time.')
    const clean: Bill = {
      ...b,
      amount,
      name: b.name.trim(),
      start: refill ? '' : b.start,
      end: b.interval ? b.end || '' : '',
      lead: refill ? null : b.lead,
    }
    if (onReview) return onReview(clean)
    if (save({ ...db, bills: [...db.bills, clean] }, clean.name + ' added.', addBillCommand(clean))) close(99)
  }

  return (
    <Sheet
      title="Add a bill"
      tall
      header={<BillHead b={b} title={draft ? 'Check this bill' : 'Add a bill'} text="The icon follows the name" />}
      footer={
        <>
          <Message>{message || error}</Message>
          <Button tone="primary" size="large" onPress={submit}>
            {onReview ? 'Use these details' : 'Add bill'}
          </Button>
        </>
      }
    >
      {paying && items.length > 0 && (
        <View style={[styles.payNow, { borderColor: line }]}>
          <Text kind="headingSmall">Paying one of these?</Text>
          {items.slice(0, 3).map((item, i) => (
            <BillDue key={item.key} item={item} first={!i} />
          ))}
        </View>
      )}
      <Form>
        {describe}
        <Field label="Name">
          <Input
            label="Name"
            value={b.name}
            maxLength={80}
            placeholder="Rent, Wi-Fi, gym"
            autoFocus={!paying && !row && !draft && !describe}
            returnKeyType="done"
            change={rename}
          />
        </Field>
        {!b.name && (
          <Chips>
            {templates.slice(0, 7).map((name, i) => (
              <Chip key={name} icon={billIcons[i]} onPress={() => rename(name)}>
                {name}
              </Chip>
            ))}
          </Chips>
        )}
        <Field label={b.variable ? 'Expected amount (optional)' : 'Amount'}>
          <AmountInput label="Bill amount" value={value} change={setValue} />
        </Field>
        {!refill && (
          <Checkbox on={b.variable} change={(variable) => change({ variable })}>
            The amount changes each time
          </Checkbox>
        )}
        <RepeatField b={b} change={change} />
        {!refill && (
          <DayStepper label="First due" day={b.start || today} change={(start) => change({ start, anchor: null })} />
        )}
        {dates.length > 1 && (
          <Text color="muted">
            Then{' '}
            {dates
              .slice(1)
              .map((day) => label(day))
              .join(', ')}{' '}
            and so on.
          </Text>
        )}
        <MoreOptions b={b} change={change} />
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({ payNow: { marginBottom: 20, paddingBottom: 12, borderBottomWidth: 1 } })

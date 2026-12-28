import { useState } from 'react'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Checkbox, Segments } from '@/components/controls'
import { AmountInput, Field, Form, Input, Message } from '@/components/fields'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { amend, cadence, retire, slot, successor, validDate } from '@/domain/bills.js'
import { billCommand, occurrenceCommand, reviseBillCommand } from '@/domain/commands.js'
import { parseAmount, toInput } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Bill, BillChange, BillItem } from '@/types'
import { BillHead, DayStepper, MoreOptions, RepeatField } from './parts'

const scopes = ['Just this one', 'Every one from now'] as const

export function EditBill({ b, item }: { b: Bill; item?: BillItem | null }) {
  const { db, today, save, close, error } = useApp()
  const { back } = useSlot()
  const { danger } = useColors()
  const refill = b.interval === null
  const [scope, setScope] = useState<(typeof scopes)[number]>(item ? scopes[0] : scopes[1])
  const [draft, setDraft] = useState(b)
  const [value, setValue] = useState(toInput(item?.amount ?? b.amount))
  const [due, setDue] = useState(item?.due || b.start || today)
  const [stopping, setStopping] = useState(false)
  const [message, setMessage] = useState('')
  const change = (patch: Partial<Bill>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  const all = scope === scopes[1] || !item

  function submit() {
    const amount = parseAmount(value)
    if (value ? !amount : !b.variable && !refill) return setMessage('Enter a positive amount.')
    if (!refill && !validDate(due)) return setMessage('Choose a valid day.')
    let next, command
    if (!all) {
      const patch: BillChange = { due, dismissed: false }
      if (amount && (item.estimate || amount !== item.amount)) patch.amount = amount
      next = amend(db, item, patch)
      command = occurrenceCommand(item, patch)
    } else {
      if (!draft.name.trim()) return setMessage('Give the bill a name.')
      const moved = item ? due !== item.due : due !== b.start
      const monthly = draft.interval !== null
      const clean = {
        ...draft,
        amount,
        name: draft.name.trim(),
        start: monthly ? (moved ? due : item?.original || draft.start || due) : '',
        // Keep the 31st as the 31st in later months unless the day was changed on purpose.
        anchor: moved || !monthly ? null : draft.anchor || Number((b.start || due).slice(-2)),
        end: draft.interval ? draft.end || '' : '',
        lead: monthly ? draft.lead : null,
      }
      if (monthly && !slot(clean, 0)) return setMessage('The last day comes before the first bill.')
      next = successor(db, b, today, clean, item?.original)
      command = reviseBillCommand(b, { ...clean, id: next.bills.at(-1)!.id }, item?.original)
    }
    if (save(next, draft.name.trim() + ' updated.', command)) close()
  }

  return (
    <Sheet
      title={'Edit ' + b.name}
      header={<BillHead b={draft} text={cadence(b.interval)} title={'Edit ' + b.name} />}
      footer={
        <>
          <Message>{message || error}</Message>
          <Button tone="primary" size="large" onPress={submit}>
            Save
          </Button>
        </>
      }
    >
      <Form>
        <Field label={b.variable || refill ? 'Expected amount' : 'Amount'}>
          <AmountInput label="Amount" value={value} change={setValue} placeholder="Not known yet" />
        </Field>
        {!refill && <DayStepper label="Due" day={due} change={setDue} />}
        {item && <Segments label="Which bills to change" values={scopes} value={scope} select={setScope} />}
        {all && (
          <MoreOptions b={draft} change={change}>
            <Field label="Name">
              <Input
                label="Name"
                value={draft.name}
                maxLength={80}
                returnKeyType="done"
                change={(name) => change({ name })}
              />
            </Field>
            <RepeatField b={draft} change={change} />
            {draft.interval !== null && (
              <Checkbox on={!!draft.variable} change={(variable) => change({ variable })}>
                The amount changes each time
              </Checkbox>
            )}
          </MoreOptions>
        )}
        {stopping ? (
          <>
            <Text color="muted">No more dates are added. Anything already due and every payment stays.</Text>
            <Buttons>
              <Button grow onPress={() => setStopping(false)}>
                Keep it
              </Button>
              <Button
                grow
                tone="danger"
                onPress={() =>
                  save(retire(db, b, today, 'ended'), b.name + ' stopped.', billCommand(b, 'end')) &&
                  close(back ? 99 : 1)
                }
              >
                Stop it
              </Button>
            </Buttons>
          </>
        ) : (
          <TextButton color={danger} style={{ alignSelf: 'center' }} onPress={() => setStopping(true)}>
            Stop this bill for good
          </TextButton>
        )}
      </Form>
    </Sheet>
  )
}

export function ResumeBill({ b }: { b: Bill }) {
  const { db, today, save, close, error } = useApp()
  const { back } = useSlot()
  const refill = b.interval === null
  const [day, setDay] = useState(() => {
    // The first date from the old schedule that has not passed yet.
    for (let i = 0; i < 1200; i++) {
      const date = slot(b, i)
      if (!date) break
      if (date >= today) return date
    }
    return today
  })
  const [message, setMessage] = useState('')
  function submit() {
    if (!refill && (day < today || (b.end && day > b.end))) return setMessage('Choose a day inside the schedule.')
    const kept = !refill && b.start && Number(day.slice(-2)) === Number(slot(b, 0)?.slice(-2))
    const patch = { start: refill ? '' : day, anchor: kept ? b.anchor || Number(b.start!.slice(-2)) : null }
    const next = successor(db, b, today, patch)
    const command = billCommand(b, 'resume', { id: next.bills.at(-1)!.id, ...patch })
    if (save(next, b.name + ' is back on.', command)) close(back ? 99 : 1)
  }
  return (
    <Sheet
      title={'Resume ' + b.name}
      header={<BillHead b={b} title={'Resume ' + b.name} text={cadence(b.interval)} />}
      footer={
        <>
          <Message>{message || error}</Message>
          <Button tone="primary" size="large" icon="play" onPress={submit}>
            Resume
          </Button>
        </>
      }
    >
      <Form>
        {!refill && <DayStepper label="Next bill on" day={day} min={today} change={setDay} />}
        <Text color="muted">Nothing is added for the time it was paused.</Text>
      </Form>
    </Sheet>
  )
}

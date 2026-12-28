import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Field, FieldRow, Form, Input, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import { effective, money, parseAmount, summary, toInput } from '@/domain/model.js'
import { accept, promised, setupTotal, untilPayday, type Fields } from './confirm'
import { EntryRows } from './EntryRows'
import { Amount, Figure, Highlight } from './parts'
import { billDrafts, next, readEntries, setupValues, start, today } from './sample.js'
import { ScheduleRows } from './ScheduleRows'
import type { DraftBill, DraftEntry, Proposal as Suggested, ProposalKind } from './types'
import { usePreview } from './usePreview'

const titles: Record<ProposalKind, string> = {
  goal: 'Savings goal',
  purchase: 'Before payday',
  setup: 'Review starting plan',
  entries: 'Review entries',
  budget: 'January budget',
  bills: 'Review bills',
}
type PlanProps = { fields: Fields; change: (key: string, value: string) => void }

function Goal({ fields, change }: PlanProps) {
  const target = parseAmount(fields.target)
  const payment = parseAmount(fields.payment)
  return (
    <>
      <Field label="Goal name">
        <Input label="Goal name" value={fields.title} maxLength={50} change={(text) => change('title', text)} />
      </Field>
      <FieldRow>
        <Amount label="Target" value={fields.target} change={(text) => change('target', text)} />
        <Amount label="Monthly saving" value={fields.payment} change={(text) => change('payment', text)} />
      </FieldRow>
      {!!target && !!payment && (
        <Highlight below={`From ₹0, with no interest. The last one is ${money(target % payment || payment)}.`}>
          {Math.ceil(target / payment) + ' contributions'}
        </Highlight>
      )}
    </>
  )
}

function Budget({ fields, change }: PlanProps) {
  const { db } = usePreview()
  const now = summary(db, start, today)
  const salary = effective(db.rates, next).salary
  const limit = parseAmount(fields.limit)
  const reserve = parseAmount(fields.reserve)
  const gap = (salary || 0) - (limit || 0) - promised(db)
  return (
    <>
      <View>
        <Text kind="headingSmall">January 2027</Text>
        <Figure label="Current monthly limit" value={now.budget} />
        <Figure label="Current reserve" value={now.reserved} />
      </View>
      <Amount label="Proposed expense limit" value={fields.limit} change={(text) => change('limit', text)} />
      <Amount label="Bill reserve within limit" value={fields.reserve} change={(text) => change('reserve', text)} />
      {limit != null && reserve != null && (
        <View>
          <Figure label="Everyday allocation" value={limit - reserve} />
          <Figure label="Expected salary" value={salary} />
          <Figure label="Savings commitments" value={promised(db)} />
          {salary ? (
            <Figure label={gap < 0 ? 'Funding gap' : 'Unallocated salary'} value={Math.abs(gap)} />
          ) : (
            <Text kind="small">No salary plan, so the funding is unknown.</Text>
          )}
        </View>
      )}
    </>
  )
}

function Purchase({ fields, change }: PlanProps) {
  const { db } = usePreview()
  const plan = untilPayday(db, fields)
  const ready = plan && parseAmount(fields.amount) != null && parseAmount(fields.saving) != null
  return (
    <>
      <FieldRow>
        <Amount label="Purchase price" value={fields.amount} change={(text) => change('amount', text)} />
        <Amount label="Savings set aside" value={fields.saving} change={(text) => change('saving', text)} />
      </FieldRow>
      {ready ? (
        <>
          <View>
            <Text kind="headingSmall">Before {fullDate(plan.payday)}</Text>
            <Figure label="Cash now" value={summary(db, start, today).cash} />
            <Figure label="Known bills" value={-plan.fixed} />
            <Figure label="Bill estimates" value={-plan.estimates} />
            <Figure label="Loan payments due" value={-plan.loan} />
          </View>
          <Highlight above={plan.left < 0 ? 'Projected shortfall' : 'Estimated remainder'}>
            {money(Math.abs(plan.left))}
          </Highlight>
          <Text color="muted">
            {`${plan.pending} pending amounts are left out. The purchase and savings come out before salary. Other spending and unplanned costs could lower the result.`}
          </Text>
        </>
      ) : (
        <Text color="muted">Check the amounts, and set a payday in Plan first.</Text>
      )}
    </>
  )
}

const setupNames = {
  salary: 'Expected monthly salary',
  rent: 'Rent',
  food: 'Food',
  wifi: 'Wi-Fi',
  saving: 'Savings target',
}

function Setup({ fields, change }: PlanProps) {
  const { db } = usePreview()
  const salary = parseAmount(fields.salary)
  const left = (salary || 0) - setupTotal(fields) - (parseAmount(fields.saving) || 0)
  return (
    <>
      <Text color="muted">
        {`January plan only. Check the amounts, or clear a line to skip it. Salary is expected on day ${effective(db.rates, next).payday || 1}. This does not record salary, schedule payments or set your starting cash.`}
      </Text>
      {Object.entries(setupNames).map(([key, title]) => (
        <View key={key} style={styles.clearable}>
          <Amount label={title} value={fields[key]} change={(text) => change(key, text)} />
          <TextButton label={'Clear ' + title} onPress={() => change(key, '')} style={styles.clear}>
            Clear
          </TextButton>
        </View>
      ))}
      <View>
        <Figure label="Planned expenses" value={setupTotal(fields)} />
        {!!salary && <Figure label="Remaining after savings" value={left} />}
      </View>
    </>
  )
}

/** What the assistant suggests, ready to be corrected. Nothing changes until it is confirmed. */
export function Proposal({ proposal, id }: { proposal: Suggested; id: string }) {
  const { db, save, close, rules, options, error } = usePreview()
  const { kind, input = '', sample } = proposal
  const [fields, setFields] = useState<Fields>(() => {
    if (kind === 'setup') return setupValues(input)
    const plan = effective(db.plans, next)
    return {
      title: proposal.title || 'Laptop',
      target: proposal.target ?? '80000',
      payment: proposal.payment ?? '5000',
      amount: proposal.amount ?? '5000',
      saving: proposal.saving ?? toInput(promised(db)),
      limit: toInput(plan.budget),
      reserve: toInput(plan.fixed || 0),
    }
  })
  const [entries, setEntries] = useState<DraftEntry[]>(() =>
    kind !== 'entries'
      ? []
      : readEntries(input, db, options.categoryHints ? rules : {}).map((row) => ({
          ...row,
          ...(sample === 'receipt' && { note: 'Farm market' }),
          ...(!options.categoryHints && { cat: '', link: null }),
        }))
  )
  const [bills, setBills] = useState<DraftBill[]>(() => (kind === 'bills' ? proposal.rows || billDrafts(input) : []))
  const [message, setMessage] = useState('')
  const [allow, setAllow] = useState(false)
  const done = useRef(false)

  const edited = () => {
    setMessage('')
    setAllow(false)
  }
  const plan: PlanProps = {
    fields,
    change(key, value) {
      edited()
      setFields((old) => ({ ...old, [key]: value }))
    },
  }
  function confirm() {
    if (done.current || db.confirmed?.includes(id)) return
    try {
      if (!save(accept(db, { id, kind, fields, entries, bills, allow }), 'Confirmed in preview.', 'sample')) return
      done.current = true
      close(99)
    } catch (problem) {
      const text = (problem as Error).message
      setMessage(text)
      setAllow(text.startsWith('Possible duplicate'))
    }
  }

  return (
    <Sheet
      title={titles[kind]}
      footer={
        <>
          <Message>{message || error}</Message>
          <Buttons>
            <Button grow onPress={() => close()}>
              Cancel
            </Button>
            <Button grow tone="primary" onPress={confirm}>
              {allow ? 'Confirm duplicate' : kind === 'purchase' ? 'Save scenario' : 'Confirm in preview'}
            </Button>
          </Buttons>
        </>
      }
    >
      <Form>
        <Text color="muted">Sample data on 27 Dec 2026. No money moves.</Text>
        {kind === 'goal' && <Goal {...plan} />}
        {kind === 'budget' && <Budget {...plan} />}
        {kind === 'purchase' && <Purchase {...plan} />}
        {kind === 'setup' && <Setup {...plan} />}
        {kind === 'entries' && (
          <EntryRows
            rows={entries}
            receipt={sample === 'receipt'}
            set={(rows) => {
              edited()
              setEntries(rows)
            }}
          />
        )}
        {kind === 'bills' && (
          <ScheduleRows
            rows={bills}
            set={(rows) => {
              edited()
              setBills(rows)
            }}
          />
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  clearable: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  clear: { minHeight: 52 },
})

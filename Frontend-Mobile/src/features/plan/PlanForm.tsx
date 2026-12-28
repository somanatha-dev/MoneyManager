import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Checkbox } from '@/components/controls'
import {
  AmountInput,
  DateField,
  DayField,
  Field,
  FieldRow,
  Form,
  isMonthDay,
  Message,
  MonthField,
} from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { planCommand } from '@/domain/commands.js'
import { datePart, effective, label, parseAmount, toInput, upsert } from '@/domain/model.js'
import { useApp } from '@/state/app'

const titles = {
  salary: 'Your salary',
  budget: 'Your limit',
  opening: 'Starting cash',
  setup: 'Your starting plan',
}

type PlanFormProps = { kind: keyof typeof titles; limit?: number }

/** One form for the salary, the limit and the starting cash. "setup" shows all three. */
export function PlanForm({ kind, limit: suggested }: PlanFormProps) {
  const { db, month, today, save, close, error } = useApp()
  const asks = (part: keyof typeof titles) => kind === 'setup' || kind === part
  const [asksSalary, asksBudget, asksOpening] = [asks('salary'), asks('budget'), asks('opening')]
  const rate = effective(db.rates, month)
  const plan = effective(db.plans, month)
  const [since, setSince] = useState(month)
  const [pay, setPay] = useState(toInput(rate.salary))
  const [payday, setPayday] = useState(String(rate.payday || 1))
  const [limit, setLimit] = useState(toInput(suggested ?? plan.budget))
  const [fixed, setFixed] = useState(toInput(plan.fixed))
  const [fixedDay, setFixedDay] = useState(String(plan.fixedDay || ''))
  const [cash, setCash] = useState(toInput(db.opening))
  const [included, setIncluded] = useState(!!db.included)
  const [start, setStart] = useState(db.start)
  const [message, setMessage] = useState('')

  function submit() {
    const salary = pay ? parseAmount(pay) : 0
    const budget = limit ? parseAmount(limit) : null
    const reserve = fixed ? parseAmount(fixed) : 0
    const opening = cash ? parseAmount(cash.replace(/^-/, '')) : 0
    if (
      (asksSalary && (salary === null || !isMonthDay(payday))) ||
      (asksBudget && ((limit && budget === null) || reserve === null || (fixedDay && !isMonthDay(fixedDay)))) ||
      (asksOpening && opening === null)
    )
      return setMessage('Check the amounts and days. Amounts can have up to two decimal places.')
    if (asksOpening && (!start || start > today || db.rows.some((row) => row.date < start)))
      return setMessage('Choose a start on or before your first entry.')

    const next = { ...db }
    if (asksSalary) next.rates = upsert(db.rates, { since, salary: salary!, payday: Number(payday) })
    if (asksBudget)
      next.plans = upsert(db.plans, { since, budget, fixed: reserve!, fixedDay: fixedDay ? Number(fixedDay) : null })
    if (asksOpening) {
      const salaryMonth = db.included || datePart(start)
      if (included && db.rows.some((row) => row.type === 'salary' && datePart(row.date) === salaryMonth))
        return setMessage('That month’s salary is already an entry. Change that entry first.')
      next.opening = cash.startsWith('-') ? -opening! : opening!
      next.included = included ? salaryMonth : null
      next.start = start
    }
    const command = planCommand({
      opening: asksOpening ? next : undefined,
      rate: asksSalary ? next.rates.at(-1) : undefined,
      plan: asksBudget ? next.plans.at(-1) : undefined,
    })
    if (save(next, 'Your plan is saved.', command)) close()
  }

  return (
    <Sheet
      title={titles[kind]}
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
        {asksSalary && (
          <FieldRow>
            <Field label="Monthly salary" style={styles.wide}>
              <AmountInput label="Monthly salary" value={pay} change={setPay} />
            </Field>
            <Field label="Payday" style={styles.slim}>
              <DayField label="Payday" value={payday} change={setPayday} />
            </Field>
          </FieldRow>
        )}
        {asksBudget && (
          <>
            <Field label="Spending limit for a month" hint="Leave it empty for no limit.">
              <AmountInput label="Spending limit" value={limit} change={setLimit} />
            </Field>
            <FieldRow>
              <Field label="Kept for bills" style={styles.half}>
                <AmountInput label="Kept for bills" value={fixed} change={setFixed} placeholder="0" />
              </Field>
              <Field label="Bills paid by day" style={styles.half}>
                <DayField label="Bills paid by day" value={fixedDay} change={setFixedDay} placeholder="Any day" />
              </Field>
            </FieldRow>
          </>
        )}
        {(asksSalary || asksBudget) && (
          <Field label="Starting from" hint="Earlier months keep what they had.">
            <MonthField label="Starting from" value={since} change={setSince} />
          </Field>
        )}
        {asksOpening && (
          <View style={{ gap: 10 }}>
            <FieldRow>
              <Field label="Cash at the start" hint="Use a minus if you were short." style={styles.half}>
                <AmountInput
                  label="Cash at the start"
                  value={cash}
                  change={setCash}
                  inputMode="text"
                  keyboardType="numbers-and-punctuation"
                />
              </Field>
              <Field label="Tracking since" style={styles.half}>
                <DateField label="Tracking since" short value={start} max={today} change={setStart} />
              </Field>
            </FieldRow>
            <Checkbox on={included} change={setIncluded}>
              {'It already has the salary for ' +
                label((db.included || datePart(start) || month) + '-01', { month: 'long', year: 'numeric' })}
            </Checkbox>
          </View>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({ half: { flex: 1 }, wide: { flex: 1.8 }, slim: { flex: 1 } })

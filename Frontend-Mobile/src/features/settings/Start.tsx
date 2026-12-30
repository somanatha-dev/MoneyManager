import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Checkbox } from '@/components/controls'
import { AmountInput, DateField, DayField, Field, FieldRow, Form, isMonthDay, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { datePart, dayOf, fresh, label, parseAmount } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { onThisPhone } from '@/state/store'

/** The first screen of a new account. Everything can be changed later in Plan. */
export function Start() {
  const { today, start, error, open } = useApp()
  const [onPhone] = useState(onThisPhone)
  const [date, setDate] = useState(today)
  const [cash, setCash] = useState('')
  const [pay, setPay] = useState('')
  const [payday, setPayday] = useState('1')
  const [limit, setLimit] = useState('')
  // Whoever starts after payday mostly has this month's salary already. Until they say something else, that is assumed.
  const [answer, setAnswer] = useState<boolean | null>(null)
  const passed = !!pay && isMonthDay(payday) && dayOf(datePart(date), Number(payday)) <= date
  const included = answer ?? passed
  const [message, setMessage] = useState('')

  function submit() {
    const opening = parseAmount(cash.replace(/^-/, '') || '0')
    const salary = pay ? parseAmount(pay) : 0
    const budget = limit ? parseAmount(limit) : 0
    const badSalary = !!pay && (!salary || !isMonthDay(payday))
    if (!date || date > today || opening == null || badSalary || budget == null)
      return setMessage('Check the date, amounts and payday. Use up to two decimal places.')
    const since = datePart(date)
    const db = fresh(date)
    db.opening = cash.startsWith('-') ? -opening : opening
    // Without an amount there is no money that could have it.
    if (included && cash) db.included = since
    if (salary) db.rates.push({ since, salary, payday: Number(payday) })
    if (budget) db.plans.push({ since, budget, fixed: 0 })
    start(db)
  }

  return (
    <Sheet
      title="Start with your numbers"
      footer={
        <>
          <Message>{message || error}</Message>
          <Button tone="primary" size="large" onPress={submit}>
            Start
          </Button>
          <View style={styles.other}>
            <TextButton onPress={() => start(fresh(today))}>Fill this in later</TextButton>
            <TextButton onPress={() => open('backup')}>
              {onPhone ? 'Bring in this phone’s entries' : 'I have a backup'}
            </TextButton>
          </View>
        </>
      }
    >
      <Form>
        <Field label="Money you have now">
          <AmountInput label="Money you have now" value={cash} change={setCash} placeholder="0" />
        </Field>
        <FieldRow>
          <Field label="Monthly salary" style={styles.wide}>
            <AmountInput label="Monthly salary" value={pay} change={setPay} placeholder="0" />
          </Field>
          <Field label="Payday" style={styles.slim}>
            <DayField label="Payday" value={payday} change={setPayday} />
          </Field>
        </FieldRow>
        <Field label="Most you want to spend in a month" hint="This is how we work out what you can spend each day.">
          <AmountInput label="Monthly spending limit" value={limit} change={setLimit} placeholder="0" />
        </Field>
        <Field label="Start tracking from">
          <DateField label="Start tracking from" value={date} max={today} change={setDate} />
        </Field>
        <Checkbox on={included} change={setAnswer}>
          {`That money already has ${label(date, { month: 'long' })}’s salary`}
        </Checkbox>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  wide: { flex: 1.8 },
  slim: { flex: 1 },
  other: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
})

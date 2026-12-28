import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Between, Card, CardHead, Empty, Pair } from '@/components/cards'
import { SplitBar } from '@/components/charts/parts'
import { Entries } from '@/components/entries'
import { Form } from '@/components/fields'
import { Press } from '@/components/Press'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { openLoans } from '@/domain/insights.js'
import { label, newest, ofType, outstanding } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Loan as LoanRow } from '@/types'

function PaidBar({ paid, rest }: { paid: number; rest: number }) {
  const { prefs } = useApp()
  const c = useColors()
  return (
    <SplitBar
      thin
      hidden={prefs.hidden}
      parts={[
        { key: 'paid', value: paid, color: c.good },
        { key: 'rest', value: rest, color: c.raisedMore },
      ]}
    />
  )
}

function OpenLoan({ loan, first }: { loan: LoanRow; first: boolean }) {
  const { today, fmt, open } = useApp()
  const { line } = useColors()
  const by = loan.due
    ? ` by ${label(loan.due, { weekday: 'short', day: 'numeric', month: 'short' })}${loan.due < today ? ', late' : ''}`
    : ''
  const text = `left to pay ${loan.note}${by}`
  return (
    <View style={[styles.loan, !first && [styles.next, { borderColor: line }]]}>
      <Press shrink={1} label={fmt(loan.rest) + ' ' + text} onPress={() => open('loan', { id: loan.id })}>
        <Text kind="figure">{fmt(loan.rest)}</Text>
        <Text kind="sub">{text}</Text>
      </Press>
      <PaidBar paid={loan.amount - loan.rest} rest={loan.rest} />
      <Between>
        <Text kind="sub">{fmt(loan.amount - loan.rest)} paid back</Text>
        <Text kind="sub">{fmt(loan.amount)} borrowed</Text>
      </Between>
      <Button tone="soft" style={{ marginTop: 6 }} onPress={() => open('entry', { type: 'repay', loan: loan.id })}>
        Record a repayment
      </Button>
    </View>
  )
}

export function BorrowingCard() {
  const { db, open } = useApp()
  const loans = openLoans(db)
  const settled = ofType(db.rows, 'borrow').filter((loan) => !loans.some((item) => item.id === loan.id)).length
  return (
    <Card>
      <CardHead title="Borrowing">
        <TextButton icon="plus" label="Record a loan" onPress={() => open('entry', { type: 'borrow' })}>
          Loan
        </TextButton>
      </CardHead>
      {loans.map((loan, i) => (
        <OpenLoan key={loan.id} loan={loan} first={!i} />
      ))}
      {!loans.length && <Empty icon="user">You don’t owe anyone.</Empty>}
      {settled > 0 && (
        <TextButton onPress={() => open('debt')}>
          {settled === 1 ? '1 loan paid back' : settled + ' loans paid back'}
        </TextButton>
      )}
    </Card>
  )
}

/** Everything about one loan. */
export function Loan({ id }: { id: string }) {
  const { db, today, fmt, open } = useApp()
  const loan = db.rows.find((row) => row.id === id)
  if (!loan)
    return (
      <Sheet title="Loan">
        <Empty>This loan was removed.</Empty>
      </Sheet>
    )
  const rest = outstanding(db, loan)
  const late = rest > 0 && loan.due && loan.due < today
  return (
    <Sheet
      title={loan.note || 'Loan'}
      footer={
        rest > 0 && (
          <Button tone="primary" size="large" onPress={() => open('entry', { type: 'repay', loan: loan.id })}>
            Record a repayment
          </Button>
        )
      }
    >
      <Form>
        <View>
          <Text kind="figure">{rest ? fmt(rest) : 'Paid back'}</Text>
          <Text kind="sub">
            {rest ? 'left of' : 'All of'} {fmt(loan.amount)}
          </Text>
        </View>
        <PaidBar paid={loan.amount - rest} rest={rest} />
        <View>
          <Pair
            name={'Borrowed ' + label(loan.date)}
            value={fmt(loan.amount)}
            onPress={() => open('entry', { id: loan.id })}
          />
          <Pair name="Pay back by" value={loan.due ? label(loan.due) + (late ? ', late' : '') : 'No date'} />
        </View>
        <View>
          <Text kind="headingSmall">Repayments</Text>
          <Entries rows={db.rows.filter((row) => row.loan === loan.id).sort(newest)} dated empty="None yet." />
        </View>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  loan: { gap: 8 },
  next: { marginTop: 18, paddingTop: 14, borderTopWidth: 1 },
})

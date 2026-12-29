import { useState } from 'react'
import { View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Pair } from '@/components/cards'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import { forecast, type Forecast } from '@/domain/forecast.js'
import { label, money, parseAmount } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { Amount, Highlight } from '../parts'

/** What the figure leaves out, in words. */
function about({ usual, pending, gap }: Forecast) {
  const names = pending.map((item) => item.b.name).join(' and ')
  return [
    'Everyday spending is not taken off.',
    usual && `At your usual pace it is about ${money(Math.round(usual / 100) * 100)} by then.`,
    names && `${names} ${pending.length === 1 ? 'has' : 'have'} no amount yet.`,
    gap?.name && `Your cash would run out on ${label(gap.date)}, when ${gap.name} is due.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** What a purchase would leave until payday. Nothing here is saved. */
export function Purchase() {
  const { db, today, fmt, ask, open } = useApp()
  const [price, setPrice] = useState('')
  const cost = parseAmount(price) || 0
  const plan = forecast(db, today, { cost })
  if (!plan)
    return (
      <Sheet title="Before payday">
        <Form>
          <Text>Set your payday first. Then this can count what is due until your next salary.</Text>
          <Button tone="primary" onPress={() => open('salary')}>
            Set salary and payday
          </Button>
        </Form>
      </Sheet>
    )
  const minus = (value: number) => (value ? '−' + fmt(value) : fmt(0))
  const parts: [name: string, value: number, always?: boolean][] = [
    ['This purchase', cost],
    ['Bills until payday', plan.fixed, true],
    ['Bills you estimated', plan.estimates],
    ['Loans due until payday', plan.owed],
    ['Already put aside for goals', plan.kept],
    ['This month’s part for goals', plan.planned],
  ]
  return (
    <Sheet title="Before payday">
      <Form>
        <Amount label="Purchase price" autoFocus value={price} change={setPrice} />
        <View>
          <Pair name="Cash now" value={fmt(plan.cash)} onPress={() => open('cash')} />
          {parts
            .filter(([, value, always]) => value > 0 || always)
            .map(([name, value]) => (
              <Pair key={name} name={name} value={minus(value)} />
            ))}
        </View>
        <Highlight
          above={`${plan.left < 0 ? 'You would be short of' : 'About this much stays'} until ${fullDate(plan.payday)}`}
        >
          {fmt(Math.abs(plan.left))}
        </Highlight>
        <Text kind="sub">{about(plan)}</Text>
        {ask && cost > 0 && (
          <TextButton onPress={() => ask(`Can I spend ${money(cost)} before payday?`)}>Ask about this</TextButton>
        )}
      </Form>
    </Sheet>
  )
}

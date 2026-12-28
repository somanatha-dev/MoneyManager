import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { DayStamp, RowItem } from '@/components/cards'
import { relative } from '@/domain/bills.js'
import { useApp } from '@/state/app'
import type { BillItem } from '@/types'

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** Buttons at the end of a row. */
export function RowActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>
}

/** One unpaid bill with its date and a way to record the payment. */
export function BillDue({ item, first }: { item: BillItem; first?: boolean }) {
  const { today, fmt, open } = useApp()
  const amount = item.amount ? (item.estimate ? 'About ' : '') + fmt(item.amount) : 'Amount not known yet'
  return (
    <RowItem
      first={first}
      lead={<DayStamp day={item.due} warn={item.due < today} />}
      title={item.b.name}
      text={amount + ', ' + lower(relative(item.due, today))}
      onPress={() => open('bill', { b: item.b, item })}
      end={
        <RowActions>
          <Button
            tone="soft"
            size="small"
            label={'Mark ' + item.b.name + ' as paid'}
            onPress={() => open('payment', { item, b: item.b })}
          >
            Mark paid
          </Button>
        </RowActions>
      }
    />
  )
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', gap: 4 } })

import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useApp } from '@/state/app'
import type { SheetOf } from '@/state/sheets'
import type { BillItem } from '@/types'
import { BillDetails } from './BillDetails'
import { EditBill, ResumeBill } from './EditBill'
import { Payment } from './Payment'

type Kinds = SheetOf<'bill'> | SheetOf<'payment'> | SheetOf<'editBill'> | SheetOf<'resume'>

/** Finds the newest copy of the bill. It may have changed while this sheet was waiting. */
export function BillSheet({ sheet }: { sheet: Kinds }) {
  const { db, items } = useApp()
  const b = db.bills.find((bill) => bill.id === sheet.b.id)
  const asked = sheet.kind === 'resume' ? null : sheet.item
  const item = asked?.key ? items.find((other) => other.key === asked.key) : asked
  if (!b || (asked && !item && sheet.kind !== 'bill'))
    return (
      <Sheet title="This bill changed">
        <Text color="muted">Close this to see the latest dates.</Text>
      </Sheet>
    )
  switch (sheet.kind) {
    case 'bill':
      return <BillDetails b={b} item={item} />
    case 'payment':
      return <Payment b={b} item={item!} onPaid={sheet.onPaid} />
    case 'editBill':
      return <EditBill b={b} item={item as BillItem | undefined} />
    case 'resume':
      return <ResumeBill b={b} />
  }
}

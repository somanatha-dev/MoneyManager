import { datePart } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { Button } from '../buttons'
import { Sheet } from '../Sheet'
import { MonthGrid } from './MonthGrid'

export function MonthSheet({ title = 'Choose a month', value, choose }: SheetOptions['month']) {
  const { month, today, goMonth, close } = useApp()
  const latest = datePart(today)
  const pick = (next: string) => {
    if (choose) choose(next)
    else goMonth(next)
    close()
  }
  return (
    <Sheet
      title={title}
      footer={
        !choose &&
        month !== latest && (
          <Button tone="primary" size="large" onPress={() => pick(latest)}>
            Back to this month
          </Button>
        )
      }
    >
      <MonthGrid value={value || month} max={choose ? undefined : latest} choose={pick} />
    </Sheet>
  )
}

import type { ReactNode } from 'react'
import { TextButton } from '@/components/buttons'
import { Checkbox } from '@/components/controls'
import { DateField, Field } from '@/components/fields'
import { Text } from '@/components/Text'
import { cadence, fullDate, slot } from '@/domain/bills.js'
import type { BillDraft } from '@/domain/describe.js'
import { money } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Bill } from '@/types'
import { Box } from './parts'

type EditBill = (patch: Partial<BillDraft>) => void
type RowsProps = {
  rows: BillDraft[]
  set: (rows: BillDraft[]) => void
  /** A bill that is already scheduled under the same name. */
  known: (bill: Bill) => Bill | null | undefined
  /** More to fill in for one bill. */
  children?: (bill: BillDraft, edit: EditBill) => ReactNode
}

/** Bills read from a sentence, to check before they are scheduled. */
export function ScheduleRows({ rows, set, known, children }: RowsProps) {
  const { open, close } = useApp()
  return (
    <>
      <Text color="muted">Scheduling adds no expenses. Estimates and pending amounts stay separate.</Text>
      {rows.map((b) => {
        const existing = known(b)
        const edit: EditBill = (patch) => set(rows.map((row) => (row === b ? { ...row, ...patch } : row)))
        const dates = [0, 1, 2].map((i) => slot(b, i)).filter((day): day is string => !!day)
        const price = b.amount ? money(b.amount) + (b.variable ? ' estimate' : ' fixed') : 'No amount yet'
        return (
          <Box key={b.id} title={b.name} remove={() => set(rows.filter((row) => row !== b))}>
            <Text kind="name">{`${price}, ${cadence(b.interval).toLowerCase()}`}</Text>
            {children?.(b, edit)}
            {b.interval !== null && (
              <Field label="First due date">
                <DateField
                  label="First due date"
                  value={b.start || ''}
                  change={(start) => edit({ start, anchor: null })}
                />
              </Field>
            )}
            <Text kind="small">
              {dates.length
                ? dates.map(fullDate).join(', then ')
                : b.interval === null
                  ? 'No due date'
                  : 'First date required'}
            </Text>
            {existing && (
              <Checkbox on={b.replace === existing.id} change={(on) => edit({ replace: on ? existing.id : '' })}>
                {`Already scheduled. Replace future dates for ${existing.name}?`}
              </Checkbox>
            )}
            <TextButton
              label={'Edit schedule of ' + b.name}
              onPress={() =>
                open('addBill', {
                  draft: b,
                  onReview: (clean) => {
                    edit(clean)
                    close()
                  },
                })
              }
            >
              Edit schedule
            </TextButton>
          </Box>
        )
      })}
    </>
  )
}

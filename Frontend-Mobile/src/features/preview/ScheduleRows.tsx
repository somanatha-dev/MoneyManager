import { TextButton } from '@/components/buttons'
import { Checkbox } from '@/components/controls'
import { DateField, Field } from '@/components/fields'
import { Text } from '@/components/Text'
import { cadence, fullDate, slot } from '@/domain/bills.js'
import { money } from '@/domain/model.js'
import { Box } from './parts'
import type { DraftBill } from './types'
import { usePreview } from './usePreview'

export function ScheduleRows({ rows, set }: { rows: DraftBill[]; set: (rows: DraftBill[]) => void }) {
  const { open, close, db } = usePreview()
  return (
    <>
      <Text color="muted">Scheduling adds no expenses. Estimates and pending amounts stay separate.</Text>
      {rows.map((b) => {
        const existing = db.bills.find(
          (bill) => bill.status !== 'ended' && bill.name.toLowerCase() === b.name.toLowerCase()
        )
        const edit = (patch: Partial<DraftBill>) => set(rows.map((row) => (row === b ? { ...row, ...patch } : row)))
        const dates = [0, 1, 2].map((i) => slot(b, i)).filter((day): day is string => !!day)
        const price = b.amount ? money(b.amount) + (b.variable ? ' estimate' : ' fixed') : 'No price yet'
        return (
          <Box key={b.id} title={b.name} remove={() => set(rows.filter((row) => row !== b))}>
            <Text kind="name">{`${price}, ${cadence(b.interval).toLowerCase()}`}</Text>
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

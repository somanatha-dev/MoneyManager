import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { IconButton } from '@/components/buttons'
import { Tile } from '@/components/cards'
import { Stepper } from '@/components/controls'
import { DateField, Field, FieldRow, Input, Select } from '@/components/fields'
import { Fold } from '@/components/Fold'
import { useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { billIcon } from '@/domain/billCards.js'
import { cadence, templates } from '@/domain/bills.js'
import { label, levels, shift } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Bill } from '@/types'

/** Sheet header for everything about one bill. */
export function BillHead({ b, text, title }: { b: Bill; text: string; title?: string }) {
  const { back, dismiss } = useSlot()
  return (
    <View style={styles.head}>
      <Tile icon={billIcon(b)} tone="bill" size={50} iconSize={25} />
      <View style={styles.fill}>
        <Text kind="heading" accessibilityRole="header" numberOfLines={2}>
          {title || b.name}
        </Text>
        <Text kind="sub">{text}</Text>
      </View>
      <IconButton filled icon={back ? 'left' : 'close'} label={back ? 'Back' : 'Close'} onPress={dismiss} />
    </View>
  )
}

type DayStepperProps = { label: string; day: string; change: (day: string) => void; min?: string; max?: string }

/** Moves a day at a time. Pressing the date opens the calendar. */
export function DayStepper({ label: name, day, change, min, max }: DayStepperProps) {
  const { open } = useApp()
  return (
    <Field label={name}>
      <Stepper
        lessLabel="A day earlier"
        moreLabel="A day later"
        atStart={!!min && day <= min}
        atEnd={!!max && day >= max}
        less={() => change(shift(day, -1))}
        more={() => change(shift(day, 1))}
        onPress={() => open('date', { title: name, value: day, min, max, choose: change })}
      >
        {day ? label(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a day'}
      </Stepper>
    </Field>
  )
}

type Change = (patch: Partial<Bill>) => void
const levelOptions = levels.map((title, i) => ({ value: String(i), title }))

export function BillChoices({ b, change }: { b: Bill; change: Change }) {
  const { db } = useApp()
  const usual = (b.template === 7 ? b.name || 'Bill name' : templates[b.template]) + ' (automatic)'
  return (
    <FieldRow>
      <Field label="Category" style={styles.fill}>
        <Select
          label="Category"
          value={b.cat || ''}
          change={(cat) => change({ cat })}
          options={[
            { value: '', title: usual },
            ...db.cats
              .filter((cat) => !cat.archived || b.cat === cat.id)
              .map((cat) => ({ value: cat.id, title: cat.name })),
          ]}
        />
      </Field>
      <Field label="How necessary" style={styles.fill}>
        <Select
          label="How necessary"
          value={String(b.level)}
          change={(level) => change({ level: Number(level) })}
          options={levelOptions}
        />
      </Field>
    </FieldRow>
  )
}

const leads = [0, 1, 2, 3, 5, 7, 14, 30]
const leadOptions = [
  { value: 'off', title: 'Don’t remind me' },
  ...leads.map((n) => ({ value: String(n), title: n ? `${n} ${n === 1 ? 'day' : 'days'} before` : 'On the day' })),
]
const repeats = [
  ...[1, 2, 3].map((n) => ({ value: String(n), title: cadence(n) })),
  { value: 'custom', title: 'Another number of months' },
  { value: '0', title: 'Once' },
  { value: 'refill', title: 'When I refill' },
]

export function RepeatField({ b, change }: { b: Bill; change: Change }) {
  const custom = (b.interval ?? 0) > 3
  return (
    <>
      <Field label="How often">
        <Select
          label="How often"
          value={custom ? 'custom' : String(b.interval ?? 'refill')}
          options={repeats}
          change={(next) =>
            change({
              interval: next === 'custom' ? 4 : next === 'refill' ? null : Number(next),
              ...(next === 'refill' ? { variable: true } : {}),
            })
          }
        />
      </Field>
      {custom && (
        <Field label="Months between bills">
          <Stepper
            lessLabel="One month less"
            moreLabel="One month more"
            atStart={b.interval === 4}
            less={() => change({ interval: b.interval! - 1 })}
            more={() => change({ interval: b.interval! + 1 })}
          >
            {b.interval + ' months'}
          </Stepper>
        </Field>
      )}
    </>
  )
}

export function MoreOptions({ b, change, children }: { b: Bill; change: Change; children?: ReactNode }) {
  return (
    <Fold title="More options">
      {children}
      <BillChoices b={b} change={change} />
      {b.interval !== null && (
        <Field label="Remind me">
          <Select
            label="Remind me"
            value={String(b.lead ?? 'off')}
            options={leadOptions}
            change={(lead) => change({ lead: lead === 'off' ? null : Number(lead) })}
          />
        </Field>
      )}
      {!!b.interval && (
        <Field label="Last day (optional)">
          <DateField label="Last day" optional value={b.end || ''} change={(end) => change({ end })} />
        </Field>
      )}
      <Field label="Notes">
        <Input
          label="Notes"
          value={b.notes || ''}
          maxLength={200}
          returnKeyType="done"
          change={(notes) => change({ notes })}
        />
      </Field>
    </Fold>
  )
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 74,
    paddingTop: 20,
    paddingBottom: 6,
    paddingLeft: 20,
    paddingRight: 16,
  },
  fill: { flex: 1, minWidth: 0 },
})

import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button, Buttons, Chip, Chips, IconButton } from '@/components/buttons'
import { Checkbox, Segments } from '@/components/controls'
import { DateField, Field, FieldRow, Form, Input, Message, Select, TimeField } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Shake } from '@/components/Shake'
import { Sheet, useSlot } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { label, levels, names, outstanding, twelve } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { appear } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { EntryType } from '@/types'
import { AfterDial, AfterStrip } from './AfterThis'
import { CategoryField, TopCategories } from './CategoryField'
import { Keypad, keyGap } from './Keypad'
import { useEntry, type EntryForm } from './useEntry'

const kinds = ['Expense', 'Bill', 'Other'] as const
const otherTypes = (Object.entries(names) as [EntryType, string][]).filter(([type]) => type !== 'expense')

/** 125000.5 reads 1,25,000.5 while it is typed. */
function grouped(value: string) {
  const [whole, ...part] = value.split('.')
  return [whole.replace(/\B(?=(\d\d)*\d{3}$)/g, ','), ...part].join('.')
}

function BigAmount({ value, size, room }: { value: string; size: number; room: number }) {
  const { prefs } = useApp()
  const c = useColors()
  const shown = prefs.hidden ? '•'.repeat(value.length) : grouped(value)
  const fit = Math.min(size, room / (shown.length * 0.58 + 0.6))
  return (
    <View
      accessible
      accessibilityLabel={'Amount, ' + (value ? (prefs.hidden ? 'hidden' : value + ' rupees') : 'empty')}
      accessibilityLiveRegion="polite"
      style={[styles.amount, { height: size * 1.12 }]}
    >
      <Text maxFontSizeMultiplier={1} style={display(fit * 0.58, 0, 1.2)}>
        ₹
      </Text>
      <Text maxFontSizeMultiplier={1} style={[display(fit, -0.05, 1.12), !value && { color: c.muted }]}>
        {shown || '0'}
      </Text>
    </View>
  )
}

function WhenFields({ form }: { form: EntryForm }) {
  const { today } = useApp()
  const { draft, change, editing, record, isExpense } = form
  return (
    <Animated.View entering={appear} style={{ gap: 12 }}>
      <FieldRow>
        <Field label="Date" style={styles.fill}>
          <DateField label="Date" value={draft.day} max={today} change={(day) => change({ day })} short />
        </Field>
        <Field label="Time (IST)" style={styles.fill}>
          <TimeField label="Time" value={draft.time} change={(time) => change({ time })} />
        </Field>
      </FieldRow>
      {isExpense && (
        <Checkbox on={draft.fixed} disabled={!!(editing && record?.bill)} change={(fixed) => change({ fixed })}>
          Count this as a bill, not everyday spending
        </Checkbox>
      )}
    </Animated.View>
  )
}

const typeHelp: Partial<Record<EntryType, string>> = {
  invest: 'Leaves your cash, and stays out of your spending limit.',
  salary: 'Record what arrived. Your usual salary stays the same.',
}

function OtherFields({ form }: { form: EntryForm }) {
  const { db, fmt } = useApp()
  const { draft, change, chooseType, editing, record, loans, problem } = form
  const { type } = draft
  return (
    <>
      {!editing && (
        <Chips>
          {otherTypes.map(([key, title]) => (
            <Chip key={key} on={type === key} onPress={() => chooseType(key)}>
              {title}
            </Chip>
          ))}
        </Chips>
      )}
      {type === 'repay' && (
        <Field label="Loan" hint={loans.length ? undefined : 'Record the borrowing first, or choose a later date.'}>
          <Select
            label="Loan"
            empty="Choose a loan"
            missing={problem.field === 'loan'}
            value={draft.loan}
            change={(loan) => change({ loan })}
            options={loans.map((loan) => ({
              value: loan.id,
              title: loan.note,
              text: fmt(outstanding(db, loan, editing ? record!.id : null)) + ' left',
            }))}
          />
        </Field>
      )}
      <Field label={type === 'borrow' ? 'Borrowed from' : 'Note'} hint={typeHelp[type]}>
        <Input
          label={type === 'borrow' ? 'Borrowed from' : 'Note'}
          missing={problem.field === 'note'}
          value={draft.note}
          maxLength={100}
          placeholder={type === 'borrow' ? 'Their name' : 'Add a note'}
          returnKeyType="done"
          change={(note) => change({ note })}
        />
      </Field>
      {type === 'borrow' && (
        <Field label="Pay back by (optional)">
          <DateField label="Pay back by" value={draft.due} min={draft.day} change={(due) => change({ due })} optional />
        </Field>
      )}
    </>
  )
}

function EditTools({ form }: { form: EntryForm }) {
  const { db, open } = useApp()
  const c = useColors()
  const [confirm, setConfirm] = useState(false)
  const record = form.record!
  if (confirm)
    return (
      <Animated.View entering={appear} style={{ gap: 12 }}>
        <Text kind="sub">
          {record.bill
            ? 'Deleting this payment removes the expense and puts its bill back. Undo restores both.'
            : 'Delete this entry? You can undo it.'}
        </Text>
        <Buttons>
          <Button grow onPress={() => setConfirm(false)}>
            Keep it
          </Button>
          <Button grow tone="danger" onPress={form.remove}>
            Delete
          </Button>
        </Buttons>
      </Animated.View>
    )
  const bill = record.bill && db.bills.find((item) => item.id === record.bill!.series)
  return (
    <Chips>
      {bill && (
        <Chip icon="calendar" onPress={() => open('bill', { b: bill })}>
          {record.bill!.name + ' bill'}
        </Chip>
      )}
      {record.type === 'expense' && !record.bill && (
        <Chip icon="repeat" onPress={() => open('addBill', { row: record })}>
          Make it a bill
        </Chip>
      )}
      <Chip icon="copy" onPress={() => open('entry', { id: record.id, copy: true })}>
        Copy
      </Chip>
      <Chip icon="trash" color={c.danger} onPress={() => setConfirm(true)}>
        Delete
      </Chip>
    </Chips>
  )
}

/** Sizes that let the whole form fit on the screen, down to a small phone. */
function useEntrySizes() {
  const { width, height, insets, wide } = useLayout()
  // A phone on its side has no height for the keypad below the form, so it stands beside it.
  const beside = width >= 700 && height < 600
  const low = height <= 760
  const above = low ? (height <= 700 ? 414 : 464) : 513
  const bottom = Math.max(20, insets.bottom + 8)
  const free = beside ? height - 96 : Math.min(height - insets.top - 12, 860) - above - keyGap * 3 - 10 - bottom
  return {
    beside,
    withDial: wide && !beside,
    room: Math.min(width - (beside ? 330 : 0), wide ? 520 : 560) - 48,
    gap: low ? 10 : 16,
    amount: low ? 54 : 72,
    showAfter: height > 700,
    key: Math.max(44, Math.min(68, (beside ? free - keyGap * 3 : free) / 4)),
  }
}

export function Entry(sheet: SheetOptions['entry']) {
  const { assist, today, open, error } = useApp()
  const form = useEntry(sheet)
  const { back, dismiss } = useSlot()
  const { draft, change, type, chooseCategory, chooseType, submit, editing, isExpense, problem, duplicate, receipt } =
    form
  const [details, showDetails] = useState(editing)
  const size = useEntrySizes()
  const title = editing ? 'Edit entry' : sheet.copy ? 'Copy entry' : 'Add an entry'

  if (form.missing)
    return (
      <Sheet title={title}>
        <Message>This entry is no longer available.</Message>
      </Sheet>
    )

  const showWhen = details || problem.field === 'details'
  const day =
    draft.day === today
      ? 'Today'
      : draft.day
        ? label(draft.day, { weekday: 'short', day: 'numeric', month: 'short' })
        : 'No date'
  const when = `${day}, ${draft.time ? twelve(draft.time) : 'no time'}`
  const row = { ...form.row, cat: draft.category?.id || 'draft' }
  // The amount and the category shake where they are. Other problems need words.
  const shakes = problem.field === 'amount' || problem.field === 'category'
  const keypad = (
    <Keypad
      type={type}
      size={size.key}
      ready={form.ready}
      saveLabel={duplicate ? 'Save anyway' : 'Save'}
      save={() => submit()}
      next={!editing && isExpense && !duplicate ? () => submit(true) : undefined}
    />
  )
  const message = shakes ? '' : problem.text || error
  const strip = size.showAfter && (!size.withDial || size.beside) && <AfterStrip row={row} />
  const suggestion = assist?.suggest({ note: draft.note, cat: draft.category?.id || '', select: chooseCategory })
  // An offer takes the place of the strip, so the keys below it stay where they are.
  const swaps = !!strip && !!suggestion
  const header = (
    <View style={styles.head}>
      <IconButton filled icon={back ? 'left' : 'close'} label={back ? 'Back' : 'Close'} onPress={dismiss} />
      <Press
        label={title + '. ' + when + ', change'}
        accessibilityState={{ expanded: showWhen }}
        onPress={() => showDetails(!details)}
        style={styles.when}
      >
        <Text kind="button" style={{ fontSize: 16 }}>
          {when}
        </Text>
        <Icon name={showWhen ? 'up' : 'down'} size={17} weight={2} />
      </Press>
      <View style={styles.headEnd}>{!editing && !sheet.copy && assist?.describe}</View>
    </View>
  )
  return (
    <Sheet
      title={title}
      header={header}
      tall
      footer={!size.beside && keypad}
      footerStays
      side={
        size.beside ? (
          <View style={styles.besideKeys}>{keypad}</View>
        ) : size.withDial && isExpense ? (
          <AfterDial row={row} width={380} />
        ) : null
      }
    >
      <Form gap={size.gap}>
        {!editing && (
          <Segments
            label="What are you adding?"
            values={kinds}
            value={isExpense ? 'Expense' : 'Other'}
            select={(kind) => {
              if (kind === 'Bill') open('addBill', { fromEntry: true })
              else if ((kind === 'Expense') !== isExpense) chooseType(kind === 'Expense' ? 'expense' : 'income')
            }}
          />
        )}
        {showWhen && <WhenFields form={form} />}
        <Shake when={problem.field === 'amount' && problem}>
          <BigAmount value={draft.value} size={size.amount} room={size.room} />
        </Shake>
        {message ? (
          <Message>{message}</Message>
        ) : duplicate ? (
          <Message tone="warn">The same amount is already here for this day. Save anyway if you paid twice.</Message>
        ) : receipt ? (
          <Message tone="good">{receipt}</Message>
        ) : (
          isExpense && (swaps ? <View style={styles.offer}>{suggestion}</View> : strip)
        )}
        {isExpense ? (
          <>
            <Shake when={problem.field === 'category' && problem}>
              <CategoryField
                category={draft.category}
                note={draft.note}
                choose={chooseCategory}
                setNote={(note) => change({ note })}
              />
            </Shake>
            {!swaps && suggestion}
            <TopCategories selected={draft.category?.id} choose={chooseCategory} />
            <Segments
              label="How necessary was it?"
              values={levels}
              value={levels[draft.level]}
              select={(name) => change({ level: levels.indexOf(name), levelChosen: true })}
            />
          </>
        ) : (
          <OtherFields form={form} />
        )}
        {editing && <EditTools form={form} />}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  amount: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingTop: 14, paddingHorizontal: 16 },
  headEnd: { width: 44 },
  offer: { flexDirection: 'row', justifyContent: 'center', marginTop: -4 },
  when: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44 },
  besideKeys: { width: 330, justifyContent: 'center', padding: 14 },
})

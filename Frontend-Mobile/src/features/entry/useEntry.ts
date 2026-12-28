import { useRef, useState } from 'react'
import { deleteEntryCommand, entryCommand } from '@/domain/commands.js'
import { withCategory } from '@/domain/categories.js'
import {
  changeEntry,
  datePart,
  effective,
  names,
  ofType,
  outstanding,
  parseAmount,
  toInput,
  uid,
} from '@/domain/model.js'
import { attempt } from '@/lib/attempt'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import type { Category, EntryType, Row } from '@/types'
import { pressKey } from './pressKey'

type Draft = {
  type: EntryType
  day: string
  time: string
  value: string
  note: string
  category: Category | null
  level: number
  /** Chosen by hand, so a new category leaves it alone. */
  levelChosen: boolean
  fixed: boolean
  due: string
  loan: string
}
type Problem = { field?: 'amount' | 'details' | 'category' | 'note' | 'loan'; text?: string }

export type EntryForm = ReturnType<typeof useEntry>

/** Everything the Add and Edit forms know: the draft, what is missing, and how it is saved. */
export function useEntry(sheet: SheetOptions['entry']) {
  const { db, date, today, time: clockTime, demo, fmt, close, save, prefs } = useApp()
  const record = db.rows.find((row) => row.id === sheet.id)
  const editing = !!record && !sheet.copy
  const firstType = record?.type || (sheet.type as EntryType) || 'expense'
  const firstDay = sheet.date || record?.date || today
  const salaryFor = (day: string) => effective(db.rates, datePart(day || date)).salary
  const [draft, setDraft] = useState<Draft>(() => {
    const category = db.cats.find((cat) => cat.id === (record?.cat || sheet.cat)) || null
    return {
      type: firstType,
      day: firstDay,
      time: record?.time || clockTime,
      value: toInput(record?.amount ?? (firstType === 'salary' ? salaryFor(firstDay) : null)),
      note: record?.note || '',
      category,
      level: record?.level ?? category?.level ?? 1,
      levelChosen: record?.level != null,
      fixed: record?.fixed ?? !!category?.fixed,
      due: record?.due || '',
      loan: record?.loan || sheet.loan || '',
    }
  })
  /**
   * What is typed so far, up to the last key. On a busy phone Save can be pressed before that key is drawn,
   * so saving reads this and never the draft on the screen.
   */
  const typed = useRef(draft)
  function edit(next: (old: Draft) => Draft) {
    typed.current = next(typed.current)
    setDraft(typed.current)
  }
  /** The second half of a double tap on Save must not save again, or complain about an empty form. */
  const savedAt = useRef(0)
  const [problem, setProblem] = useState<Problem>({})
  const [duplicate, setDuplicate] = useState(false)
  const [receipt, setReceipt] = useState('')

  const loansOn = (day: string) =>
    ofType(db.rows, 'borrow').filter((row) => row.date <= day && outstanding(db, row, editing ? record.id : null) > 0)

  function clearPrompts() {
    setDuplicate(false)
    setProblem({})
    setReceipt('')
  }
  function change(patch: Partial<Draft>) {
    edit((old) => ({ ...old, ...patch }))
    clearPrompts()
  }
  /** One key of the keypad. It never changes, so only the amount is drawn again while someone types. */
  function type(key: string) {
    edit((old) => ({ ...old, value: key === 'clear' ? '' : pressKey(old.value, key) }))
    clearPrompts()
  }
  const paysBill = editing && !!record.bill
  function chooseCategory(category: Category) {
    edit((old) => ({
      ...old,
      category,
      level: old.levelChosen ? old.level : category.level,
      fixed: !!category.fixed || paysBill,
    }))
    clearPrompts()
  }
  function chooseType(type: EntryType) {
    change({ type, value: toInput(type === 'salary' && !prefs.hidden ? salaryFor(draft.day) : null) })
  }

  function check({ type, value, day, time, category, note, loan }: Draft): Problem | null {
    if (!parseAmount(value)) return { field: 'amount', text: 'Enter a positive amount with up to two decimal places.' }
    if (!day || day > today || !time || (!demo && day === today && time > clockTime))
      return { field: 'details', text: 'Choose a valid date and time.' }
    if (type === 'expense' && !category) return { field: 'category', text: 'Say what it was for.' }
    if (type === 'borrow' && !note.trim()) return { field: 'note', text: 'Enter the lender’s name.' }
    if (type === 'repay' && !loansOn(day).some((item) => item.id === loan))
      return { field: 'loan', text: 'Choose the loan you are paying back.' }
    return null
  }

  /** A draft as it would be stored. */
  function toRow({ type, value, day, time, category, note, level, fixed, loan, due }: Draft, id: string): Row {
    return {
      id,
      ...(paysBill ? { bill: record.bill } : {}),
      ...{ date: day, time, type, amount: parseAmount(value) as number, note: note.trim() },
      ...(type === 'expense' ? { cat: category?.id, level, fixed: fixed || paysBill } : {}),
      ...(type === 'repay' ? { loan } : {}),
      ...(type === 'borrow' ? { due } : {}),
    }
  }

  function submit(another = false) {
    if (Math.abs(Date.now() - savedAt.current) < 500) return
    const now = typed.current
    const missing = check(now)
    if (missing) return setProblem(missing)
    const row = toRow(now, editing ? record.id : uid())
    const spent = now.type === 'expense'
    const twin = db.rows.some(
      (item) =>
        item.id !== row.id &&
        item.type === row.type &&
        item.date === row.date &&
        item.amount === row.amount &&
        (spent ? item.cat === row.cat : item.note === row.note && item.loan === row.loan)
    )
    if (twin && !duplicate && row.type !== 'salary') return setDuplicate(true)
    const saved = (spent ? now.category!.name : names[row.type]) + ', ' + fmt(row.amount)
    const { next, text } = attempt(() => changeEntry(spent ? withCategory(db, now.category) : db, row))
    if (!next) return setProblem({ text })
    const command = entryCommand(row, {
      edit: editing,
      // Look-alikes were asked about above, with everything this phone knows.
      allowDuplicate: true,
      category: spent && !db.cats.some((cat) => cat.id === row.cat) ? now.category : null,
    })
    if (!save(next, editing ? 'Updated. ' + saved : saved, command)) return
    savedAt.current = Date.now()
    if (!another) return close()
    clearPrompts()
    edit((old) => ({ ...old, value: '', note: '', category: null, level: 1, levelChosen: false, fixed: false }))
    setReceipt(saved)
  }

  function remove() {
    const { next, text } = attempt(() => changeEntry(db, record!, true))
    if (!next) return setProblem({ text })
    if (save(next, 'Entry deleted.', deleteEntryCommand(record!.id))) close()
  }

  const amount = parseAmount(draft.value)
  const isExpense = draft.type === 'expense'
  return {
    ...{ draft, change, type, chooseCategory, chooseType, submit, remove },
    /** The entry as it stands now, to show what it would change. */
    row: toRow(draft, editing ? record.id : 'draft'),
    ...{ record, editing, amount, isExpense, loans: loansOn(draft.day), problem, duplicate, receipt },
    missing: !!sheet.id && !record,
    ready: !!amount && (!isExpense || !!draft.category),
  }
}

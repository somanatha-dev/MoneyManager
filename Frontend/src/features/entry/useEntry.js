import { deleteEntryCommand, entryCommand } from '../../domain/commands.js'
import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { withCategory } from '../../domain/categories.js'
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
} from '../../domain/model.js'

// Everything the Add and Edit forms know: the draft, what is missing, and how it is saved.
export function useEntry(modal) {
  const { db, date, today, time: clockTime, demo, fmt, close, save, prefs } = useApp()
  const record = db.rows.find((row) => row.id === modal.id)
  const editing = !!record && !modal.copy
  const firstType = record?.type || modal.type || 'expense'
  const firstDay = modal.date || record?.date || today
  const salaryFor = (day) => effective(db.rates, datePart(day || date)).salary
  const [draft, setDraft] = useState(() => {
    const category = db.cats.find((cat) => cat.id === (record?.cat || modal.cat)) || null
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
      loan: record?.loan || modal.loan || '',
    }
  })
  const [problem, setProblem] = useState({})
  const [duplicate, setDuplicate] = useState(false)
  const [receipt, setReceipt] = useState('')

  const amount = parseAmount(draft.value)
  const isExpense = draft.type === 'expense'
  const loans = ofType(db.rows, 'borrow').filter(
    (row) => row.date <= draft.day && outstanding(db, row, editing ? record.id : null) > 0
  )

  function clearPrompts() {
    setDuplicate(false)
    setProblem({})
    setReceipt('')
  }
  function change(patch) {
    setDraft((old) => ({ ...old, ...patch }))
    clearPrompts()
  }
  function chooseCategory(category) {
    change({
      category,
      level: draft.levelChosen ? draft.level : category.level,
      fixed: !!category.fixed || !!(editing && record.bill),
    })
  }
  function chooseType(type) {
    change({ type, value: toInput(type === 'salary' && !prefs.hidden ? salaryFor(draft.day) : null) })
  }

  function check() {
    const { type, day, time, category, note, loan } = draft
    if (!amount) return { field: 'amount', text: 'Enter a positive amount with up to two decimal places.' }
    if (!day || day > today || !time || (!demo && day === today && time > clockTime))
      return { field: 'details', text: 'Choose a valid date and time.' }
    if (isExpense && !category) return { field: 'category', text: 'Say what it was for.' }
    if (type === 'borrow' && !note.trim()) return { field: 'note', text: 'Enter the lender’s name.' }
    if (type === 'repay' && !loans.some((item) => item.id === loan))
      return { field: 'loan', text: 'Choose the loan you are paying back.' }
    return null
  }

  function toRow(id = editing ? record.id : 'draft') {
    const { type, day, time, category, note, level, fixed, loan, due } = draft
    return {
      id,
      ...(editing && record.bill ? { bill: record.bill } : {}),
      ...{ date: day, time, type, amount, note: note.trim() },
      ...(isExpense ? { cat: category?.id, level, fixed: fixed || !!(editing && record.bill) } : {}),
      ...(type === 'repay' ? { loan } : {}),
      ...(type === 'borrow' ? { due } : {}),
    }
  }

  async function submit(another = false) {
    const missing = check()
    if (missing) return setProblem(missing)
    const row = toRow(editing ? record.id : uid())
    const twin = db.rows.some(
      (item) =>
        item.id !== row.id &&
        item.type === row.type &&
        item.date === row.date &&
        item.amount === row.amount &&
        (isExpense ? item.cat === row.cat : item.note === row.note && item.loan === row.loan)
    )
    if (twin && !duplicate && row.type !== 'salary') return setDuplicate(true)
    try {
      const saved = `${isExpense ? draft.category.name : names[row.type]}, ${fmt(amount)}`
      const next = changeEntry(isExpense ? withCategory(db, draft.category) : db, row)
      const command = entryCommand(row, {
        edit: editing,
        allowDuplicate: duplicate,
        category: isExpense && !db.cats.some(c => c.id === row.cat) ? draft.category : null,
      })
      if (!await save(next, editing ? 'Updated. ' + saved : saved, command)) return
      if (!another) return close()
      clearPrompts()
      setDraft({ ...draft, value: '', note: '', category: null, level: 1, levelChosen: false, fixed: false })
      setReceipt(saved)
    } catch (failure) {
      setProblem({ text: failure.message })
    }
  }

  async function remove() {
    try {
      if (await save(changeEntry(db, record, true), 'Entry deleted.', deleteEntryCommand(record.id))) close()
    } catch (failure) {
      setProblem({ text: failure.message })
    }
  }

  return {
    ...{ draft, change, chooseCategory, chooseType, submit, remove, toRow },
    ...{ record, editing, amount, isExpense, loans, problem, setProblem, duplicate, receipt },
    missing: !!modal.id && !record,
    ready: !!amount && (!isExpense || !!draft.category),
  }
}

import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Segments } from '../../components/controls.jsx'
import { CategoryIcon } from '../../components/entries.jsx'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  changeEntry,
  datePart,
  effective,
  label,
  levels,
  names,
  newest,
  ofType,
  outstanding,
  parseAmount,
  toInput,
  twelve,
  uid,
} from '../../domain/model.js'

export function Entry({ modal, back }) {
  const { assist, db, date, today, now, demo, fmt, open, close, save, prefs, error } = useApp()
  const record = db.rows.find((row) => row.id === modal.id)
  const editing = !!record && !modal.copy
  const initialType = record?.type || modal.type || 'expense'
  const initialDate = modal.date || record?.date || today
  const [type, setType] = useState(initialType)
  const [day, setDay] = useState(initialDate)
  const [time, setTime] = useState(record?.time || (demo ? '21:30' : now.slice(11, 16)))
  const [value, setValue] = useState(
    toInput(
      record?.amount ??
        (initialType === 'salary' ? effective(db.rates, datePart(initialDate)).salary : null)
    )
  )
  const [note, setNote] = useState(record?.note || '')
  const [cat, setCat] = useState(record?.cat || '')
  const [priority, setPriority] = useState(record?.level ?? 0)
  const [fixed, setFixed] = useState(record?.fixed || false)
  const [due, setDue] = useState(record?.due || '')
  const [loan, setLoan] = useState(record?.loan || modal.loan || '')
  const [message, setMessage] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [receipt, setReceipt] = useState('')
  const isExpense = type === 'expense'
  const candidates = db.cats
    .filter((category) => !category.archived)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  const selected = db.cats.find((category) => category.id === cat)
  const recent = db.rows
    .filter((t) => t.type === 'expense')
    .sort(newest)
    .map((t) => t.cat)
  const rank = (c) => (c.pinned ? -1 : recent.includes(c.id) ? recent.indexOf(c.id) : Infinity)
  const quick = candidates.sort((a, b) => rank(a) - rank(b)).slice(0, 5)
  if (selected && !quick.includes(selected)) quick.splice(4, 1, selected)
  const loans = ofType(db.rows, 'borrow').filter(
    (row) => row.date <= day && outstanding(db, row, editing ? record.id : null) > 0
  )
  const amount = parseAmount(value)

  function clearPrompt() {
    setDuplicate(false)
    setMessage('')
    setReceipt('')
  }

  function chooseCategory(category) {
    setCat(category.id)
    setPriority(category.level)
    setFixed(!!category.fixed || !!(editing && record.bill))
    clearPrompt()
  }

  function submit(event) {
    event.preventDefault()
    if (!amount) {
      setMessage('Enter a positive amount with up to two decimal places.')
      return
    }
    if (!day || day > today || !time || (!demo && day === today && time > now.slice(11, 16))) {
      setMessage('Choose a valid date and time.')
      return
    }
    if (isExpense && !cat) {
      setMessage('Choose an expense category.')
      return
    }
    if (type === 'borrow' && !note.trim()) {
      setMessage('Enter the lender’s name.')
      return
    }
    if (type === 'repay' && !loans.some((item) => item.id === loan)) {
      setMessage('Choose the loan you are repaying.')
      return
    }
    const row = {
      id: editing ? record.id : uid(),
      ...(editing && record.bill ? { bill: record.bill, fixed: true } : {}),
      date: day,
      time,
      type,
      amount,
      note: note.trim(),
      ...(isExpense ? { cat, level: priority, fixed } : {}),
      ...(type === 'repay' ? { loan } : {}),
      ...(type === 'borrow' ? { due } : {}),
    }
    const match = db.rows.some(
      (item) =>
        item.id !== row.id &&
        item.type === type &&
        item.date === day &&
        item.amount === amount &&
        (isExpense ? item.cat === cat : item.note === row.note && item.loan === row.loan)
    )
    if (!duplicate && match && type !== 'salary') {
      setDuplicate(true)
      return
    }
    try {
      const next = changeEntry(db, row)
      const saved =
        (editing ? 'Updated ' : 'Saved ') +
        fmt(amount) +
        (isExpense && selected ? ' to ' + selected.name : '') +
        '.'
      if (!save(next, saved)) return
      if (event.nativeEvent.submitter?.value === 'next') {
        if (assist) {
          setCat('')
          setPriority(0)
          setFixed(false)
        }
        setValue('')
        setNote('')
        setDuplicate(false)
        setReceipt(saved)
        setMessage('')
        event.currentTarget.querySelector('[data-focus]')?.focus()
      } else close()
    } catch (failure) {
      setMessage(failure.message)
    }
  }

  function remove() {
    try {
      if (save(changeEntry(db, record, true), 'Entry deleted.')) close()
    } catch (failure) {
      setConfirm(false)
      setMessage(failure.message)
    }
  }

  function selectType(next) {
    setType(next)
    setValue(
      toInput(
        next === 'salary' && !prefs.hidden ? effective(db.rates, datePart(day || date)).salary : null
      )
    )
  }

  return (
    <Dialog title={editing ? 'Edit entry' : modal.copy ? 'Duplicate entry' : 'Add entry'} back={back}>
      {modal.id && !record ? (
        <FormError>This entry is no longer available.</FormError>
      ) : (
        <form className="form entry-form" onSubmit={submit} onChange={clearPrompt}>
          {!editing && (
            <Segments
              values={['Expense', 'Bill', 'Other types']}
              label="Add type"
              value={isExpense ? 'Expense' : 'Other types'}
              select={(v) =>
                v === 'Bill'
                  ? open('addBill', { fromEntry: true })
                  : v === 'Expense'
                    ? !isExpense && selectType('expense')
                    : isExpense && selectType('income')
              }
            />
          )}
          {!editing && isExpense && assist?.describe}
          {editing && record.bill && (
            <button
              className="text-button"
              type="button"
              onClick={() => open('bill', { b: db.bills.find((b) => b.id === record.bill.series) })}
            >
              {record.bill.name} · Bill details <Icon name="right" />
            </button>
          )}
          <details
            className="entry-details"
            open={editing || type === 'borrow' || type === 'repay' ? true : undefined}
          >
            <summary>
              <b>Amount</b>
              <Icon name="calendar" size={16} />
              {day === today ? 'Today' : day ? label(day) : 'Date'}, {time ? twelve(time) : 'Time'}{' '}
              {fixed ? ' · Bill' : ''}
              <Icon name="down" size={16} />
            </summary>
            <div className="form-grid">
              <Field label="Date">
                <input
                  type="date"
                  value={day}
                  max={today}
                  onChange={(event) => setDay(event.target.value)}
                />
              </Field>
              <Field label="Time (IST)">
                <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
              </Field>
            </div>
            {isExpense && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  disabled={!!(editing && record.bill)}
                  checked={fixed}
                  onChange={(event) => setFixed(event.target.checked)}
                />
                Fixed bill · excluded from everyday pace
              </label>
            )}
            {type === 'borrow' && (
              <Field label="Due date (optional)">
                <input
                  type="date"
                  value={due}
                  min={day}
                  onChange={(event) => setDue(event.target.value)}
                />
              </Field>
            )}
          </details>
          <div className="entry-amount-block">
            {!isExpense && (
              <Field label="Entry type">
                <select
                  value={type}
                  disabled={editing}
                  onChange={(event) => selectType(event.target.value)}
                >
                  {Object.entries(names).map(([key, title]) => (
                    <option key={key} value={key}>
                      {title}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <AmountInput
              data-long={value.length > 8 ? '' : undefined}
              value={value}
              change={setValue}
              label="Amount"
              focus
              placeholder="0"
            />
          </div>
          {isExpense && (
            <>
              <div className="between category-head">
                <h3>Category</h3>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => open('pick', { select: chooseCategory })}
                >
                  <Icon name="search" size={16} />
                  Search or create
                </button>
              </div>
              <div className="category-grid">
                {quick.map((category) => (
                  <button
                    type="button"
                    key={category.id}
                    aria-pressed={category.id === cat}
                    onClick={() => chooseCategory(category)}
                  >
                    <CategoryIcon cat={category.id} />
                    <span>{category.name}</span>
                  </button>
                ))}
                <button type="button" onClick={() => open('pick', { select: chooseCategory })}>
                  <span className="category-icon">
                    <Icon name="plus" />
                  </span>
                  <span>More</span>
                </button>
              </div>
              <div className="priority-field">
                <h3>How necessary was it?</h3>
                <Segments
                  values={levels}
                  label="Expense priority"
                  value={levels[priority]}
                  select={(name) => {
                    setPriority(levels.indexOf(name))
                    clearPrompt()
                  }}
                />
              </div>
            </>
          )}
          {type === 'repay' && (
            <Field
              label="Loan"
              hint={!loans.length ? 'Record borrowing first, or choose a later date.' : undefined}
            >
              <select value={loan} onChange={(event) => setLoan(event.target.value)}>
                <option value="">Choose a loan</option>
                {loans.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.note} · {fmt(outstanding(db, item, editing ? record.id : null))} left
                  </option>
                ))}
              </select>
            </Field>
          )}
          {type === 'invest' && (
            <p className="form-hint">Reduces cash and stays out of your expense budget.</p>
          )}
          {type === 'salary' && (
            <p className="form-hint">
              Record the money you received. Your recurring pay stays the same.
            </p>
          )}
          {isExpense && <small>Category is what you bought. Priority is how necessary it felt.</small>}
          <div className="entry-note">
            <h3>{type === 'borrow' ? 'Lender' : 'Note'}</h3>
            <input
              aria-label={type === 'borrow' ? 'Lender name' : 'Note'}
              value={note}
              maxLength={100}
              onChange={(event) => setNote(event.target.value)}
              placeholder={type === 'borrow' ? 'Lender’s name' : 'Add a note or purchase name'}
            />
          </div>
          {isExpense && assist?.suggest({ note, cat, select: (category) => {
            setCat(category.id)
            setFixed(!!category.fixed || !!record?.bill)
            clearPrompt()
          } })}
          {editing && isExpense && !record.bill && (
            <button
              type="button"
              className="text-button"
              onClick={() => open('addBill', { row: record })}
            >
              Schedule a future bill
              <Icon name="right" />
            </button>
          )}
          {confirm && record?.bill && (
            <p>
              Deleting this payment removes the expense and reopens its dated bill. Undo restores both.
            </p>
          )}
          <FormError>{message || error}</FormError>
          {receipt && (
            <div className="inline-receipt" role="status">
              <Icon name="check" />
              {receipt}
            </div>
          )}
          {duplicate && (
            <div className="warning-box" role="status">
              A matching entry exists on this date. Save anyway if you made both payments.
            </div>
          )}
          {confirm ? (
            <div className="buttons">
              <button type="button" className="btn secondary" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button type="button" className="btn danger" onClick={remove}>
                Confirm delete
              </button>
            </div>
          ) : (
            <div className="buttons entry-buttons">
              <button type="submit" className="btn primary main-save" value="save">
                {duplicate
                  ? 'Save anyway'
                  : editing
                    ? 'Save changes'
                    : type === 'salary'
                      ? 'Confirm salary'
                      : amount
                        ? 'Save ' + fmt(amount)
                        : 'Save entry'}
                <Icon name="check" size={17} />
              </button>
              {!editing && isExpense && !duplicate && (
                <button type="submit" className="btn secondary next-save" value="next">
                  Save + next
                </button>
              )}
              {editing && (
                <div className="edit-tools">
                  <button
                    type="button"
                    className="icon-button framed"
                    aria-label="Duplicate entry"
                    onClick={() => open('entry', { id: record.id, copy: true })}
                  >
                    <Icon name="copy" />
                  </button>
                  <button
                    type="button"
                    className="icon-button framed danger-text"
                    aria-label="Delete entry"
                    onClick={() => setConfirm(true)}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </Dialog>
  )
}

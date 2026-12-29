import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { CloseButton, Dialog } from '../../components/Dialog.jsx'
import { Segments } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { rankCategories } from '../../domain/categories.js'
import { label, levels, names, outstanding, twelve } from '../../domain/model.js'
import { AfterDial, AfterStrip } from './AfterThis.jsx'
import { CategoryField, TopCategories } from './CategoryField.jsx'
import { Keypad } from './Keypad.jsx'
import { useEntry } from './useEntry.js'

const kinds = ['Expense', 'Bill', 'Other']
const otherTypes = Object.entries(names).filter(([type]) => type !== 'expense')

function AmountField({ value, change, problem }) {
  const { prefs } = useApp()
  return (
    <label className={'big-amount' + (problem ? ' nag' : '')} data-long={value.length > 7 || undefined}>
      <span aria-hidden="true">₹</span>
      <input
        aria-label="Amount"
        data-focus=""
        type={prefs.hidden ? 'password' : 'text'}
        // The keypad below replaces the phone keyboard.
        inputMode={matchMedia('(max-width: 699px)').matches ? 'none' : 'decimal'}
        autoComplete={prefs.hidden ? 'new-password' : 'off'}
        maxLength={13}
        placeholder="0"
        value={value}
        style={{ width: `${Math.max(1, value.length) * 0.62 + 0.15}em` }}
        onChange={(event) => change(event.target.value.replace(/[,\s₹]/g, ''))}
      />
    </label>
  )
}

function WhenFields({ form }) {
  const { today } = useApp()
  const { draft, change, editing, record, isExpense } = form
  return (
    <div className="form">
      <div className="form-grid">
        <Field label="Date">
          <input type="date" value={draft.day} max={today} onChange={(e) => change({ day: e.target.value })} />
        </Field>
        <Field label="Time (IST)">
          <input type="time" value={draft.time} onChange={(e) => change({ time: e.target.value })} />
        </Field>
      </div>
      {isExpense && (
        <label className="checkbox">
          <input
            type="checkbox"
            disabled={!!(editing && record.bill)}
            checked={draft.fixed}
            onChange={(e) => change({ fixed: e.target.checked })}
          />
          Count this as a bill, not everyday spending
        </label>
      )}
    </div>
  )
}

const typeHelp = {
  invest: 'Leaves your cash, and stays out of your spending limit.',
  salary: 'Record what arrived. Your usual salary stays the same.',
}

function OtherFields({ form }) {
  const { db, fmt } = useApp()
  const { draft, change, chooseType, editing, record, loans, problem } = form
  const { type } = draft
  return (
    <>
      {!editing && (
        <div className="chips" role="group" aria-label="Entry type">
          {otherTypes.map(([key, title]) => (
            <button
              type="button"
              className="chip"
              key={key}
              aria-pressed={type === key}
              onClick={() => chooseType(key)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {type === 'repay' && (
        <Field label="Loan" hint={loans.length ? undefined : 'Record the borrowing first, or choose a later date.'}>
          <select
            className={problem.field === 'loan' ? 'nag' : undefined}
            value={draft.loan}
            onChange={(e) => change({ loan: e.target.value })}
          >
            <option value="">Choose a loan</option>
            {loans.map((loan) => (
              <option key={loan.id} value={loan.id}>
                {loan.note}, {fmt(outstanding(db, loan, editing ? record.id : null))} left
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={type === 'borrow' ? 'Borrowed from' : 'Note'} hint={typeHelp[type]}>
        <input
          className={problem.field === 'note' ? 'nag' : undefined}
          value={draft.note}
          maxLength={100}
          placeholder={type === 'borrow' ? 'Their name' : 'Add a note'}
          onChange={(e) => change({ note: e.target.value })}
        />
      </Field>
      {type === 'borrow' && (
        <Field label="Pay back by (optional)">
          <input type="date" value={draft.due} min={draft.day} onChange={(e) => change({ due: e.target.value })} />
        </Field>
      )}
    </>
  )
}

function EditTools({ form }) {
  const { db, open } = useApp()
  const [confirm, setConfirm] = useState(false)
  const { record } = form
  if (confirm)
    return (
      <>
        <p>
          {record.bill
            ? 'Deleting this payment removes the expense and puts its bill back. Undo restores both.'
            : 'Delete this entry? You can undo it.'}
        </p>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => setConfirm(false)}>
            Keep it
          </button>
          <button type="button" className="btn danger" onClick={form.remove}>
            Delete
          </button>
        </div>
      </>
    )
  return (
    <div className="edit-tools">
      {record.bill && (
        <button
          type="button"
          className="chip"
          onClick={() => open('bill', { b: db.bills.find((b) => b.id === record.bill.series) })}
        >
          <Icon name="calendar" size={18} />
          {record.bill.name} bill
        </button>
      )}
      {record.type === 'expense' && !record.bill && (
        <button type="button" className="chip" onClick={() => open('addBill', { row: record })}>
          <Icon name="repeat" size={18} />
          Make it a bill
        </button>
      )}
      <button type="button" className="chip" onClick={() => open('entry', { id: record.id, copy: true })}>
        <Icon name="copy" size={18} />
        Copy
      </button>
      <button type="button" className="chip danger-text" onClick={() => setConfirm(true)}>
        <Icon name="trash" size={18} />
        Delete
      </button>
    </div>
  )
}

function SaveButtons({ form, saveLabel }) {
  const { editing, isExpense, duplicate, ready, submit } = form
  return (
    <div className="entry-buttons">
      <div className="buttons">
        <button className="btn primary large" data-ready={ready}>
          {saveLabel}
        </button>
        {!editing && isExpense && !duplicate && (
          <button type="button" className="btn large" onClick={() => submit(true)}>
            Save and add another
          </button>
        )}
      </div>
      <p className="keys">
        <span>
          <kbd>Enter</kbd>Save
        </span>
        {isExpense && (
          <span>
            <kbd>Alt 1 to 5</kbd>Category
          </span>
        )}
        <span>
          <kbd>Esc</kbd>Close
        </span>
      </p>
    </div>
  )
}

// One place under the amount for whatever matters now, so the keypad never covers it.
function EntryMessage({ problem, duplicate, receipt, children }) {
  if (problem) return <FormError>{problem}</FormError>
  if (duplicate)
    return (
      <p className="warning-box" role="status">
        The same amount is already here for this day. Save anyway if you paid twice.
      </p>
    )
  if (receipt)
    return (
      <p className="receipt" role="status">
        <Icon name="check" />
        {receipt}
      </p>
    )
  return children
}

export function Entry({ modal, back }) {
  const { assist, db, today, open, error } = useApp()
  const form = useEntry(modal)
  const { draft, change, chooseCategory, chooseType, submit, editing, isExpense, problem, duplicate, receipt } = form
  const [typing, setTyping] = useState(false)
  const [details, showDetails] = useState(editing)
  const formRef = useRef(null)
  const title = editing ? 'Edit entry' : modal.copy ? 'Copy entry' : 'Add an entry'

  // After "Save and next" the cursor is ready for the next amount.
  useEffect(() => {
    if (receipt) formRef.current?.querySelector('[data-focus]')?.focus()
  }, [receipt])

  if (form.missing)
    return (
      <Dialog title={title} back={back}>
        <FormError>This entry is no longer available.</FormError>
      </Dialog>
    )

  const showWhen = details || problem.field === 'details'
  const when = `${draft.day === today ? 'Today' : draft.day ? label(draft.day, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date'}, ${draft.time ? twelve(draft.time) : 'no time'}`
  const saveLabel = duplicate ? 'Save anyway' : 'Save'
  const row = { ...form.toRow(), cat: draft.category?.id || 'draft' }
  const suggestion = assist.suggest({ note: draft.note, cat: draft.category?.id || '' })
  const nagsVisibly = ['amount', 'category'].includes(problem.field)

  function onKeyDown(event) {
    const index = event.altKey && isExpense ? Number(event.key) : 0
    const cat = index >= 1 && index <= 5 && rankCategories(db)[index - 1]
    if (!cat) return
    event.preventDefault()
    chooseCategory(db.cats.find((item) => item.id === cat.id))
  }

  return (
    <Dialog
      className={'entry' + (isExpense ? ' with-dial' : '')}
      title={title}
      header={
        <header className="entry-head">
          <CloseButton className="filled" back={back} />
          <button
            type="button"
            className="text-button plain"
            aria-expanded={showWhen}
            onClick={() => showDetails(!details)}
          >
            {when}
            <Icon name={showWhen ? 'up' : 'down'} size={17} weight={2} />
          </button>
        </header>
      }
    >
      <form
        className="form entry-form"
        noValidate
        ref={formRef}
        data-typing={typing || undefined}
        onKeyDown={onKeyDown}
        onAnimationEnd={() => nagsVisibly && form.setProblem({ ...problem, field: '' })}
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="entry-pane">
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
          <AmountField value={draft.value} change={(value) => change({ value })} problem={problem.field === 'amount'} />
          <p className="sr-only" role="alert">
            {nagsVisibly ? problem.text : ''}
          </p>
          <EntryMessage problem={nagsVisibly ? '' : problem.text || error} {...{ receipt, duplicate }}>
            {isExpense && (suggestion || <AfterStrip row={row} />)}
          </EntryMessage>
          {isExpense ? (
            <>
              <CategoryField
                {...{ typing, setTyping }}
                category={draft.category}
                note={draft.note}
                choose={chooseCategory}
                clear={() => change({ category: null, note: '' })}
                setNote={(note) => change({ note })}
                nag={problem.field === 'category'}
              />
              {!typing && (
                <>
                  <TopCategories selected={draft.category?.id} choose={chooseCategory} />
                  <Segments
                    label="How necessary was it?"
                    values={levels}
                    value={levels[draft.level]}
                    select={(name) => change({ level: levels.indexOf(name), levelChosen: true })}
                  />
                  {!editing && assist.describe}
                </>
              )}
            </>
          ) : (
            <OtherFields form={form} />
          )}
          {editing && !typing && <EditTools form={form} />}
          {!typing && (
            <>
              <Keypad
                value={draft.value}
                change={(value) => change({ value })}
                ready={form.ready}
                saveLabel={saveLabel}
                next={!editing && isExpense && !duplicate ? () => submit(true) : undefined}
              />
              <SaveButtons form={form} saveLabel={saveLabel} />
            </>
          )}
        </div>
        {isExpense && <AfterDial row={row} />}
      </form>
    </Dialog>
  )
}

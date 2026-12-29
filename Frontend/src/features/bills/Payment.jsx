import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { allowance, dayIsOver } from '../../domain/allowance.js'
import { fullDate, likelyMatches, recordBill } from '../../domain/bills.js'
import { billCommand } from '../../domain/commands.js'
import { datePart, label, parseAmount, toInput } from '../../domain/model.js'
import { BillChoices, BillHead, DayStepper } from './parts.jsx'

function describe(db, row, fmt) {
  const name = row.note || db.cats.find((cat) => cat.id === row.cat)?.name
  return [name, fullDate(row.date), fmt(row.amount)].filter(Boolean).join(', ')
}

// Use an expense that is already in the ledger instead of adding a second one.
function LinkExisting({ matches, id, pick }) {
  const { db, fmt } = useApp()
  const [search, setSearch] = useState('')
  const rows = db.rows
    .filter((row) => row.type === 'expense' && !row.bill)
    .filter((row) =>
      `${describe(db, row, fmt)} ${row.date} ${row.amount / 100}`.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => matches.includes(b) - matches.includes(a) || b.date.localeCompare(a.date))
  return (
    <>
      <p>It keeps its date, amount and category, and counts as a bill from now on.</p>
      <div className="search-field">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Name, date or amount"
          aria-label="Find an expense"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="link-list">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className="choice"
            aria-pressed={row.id === id}
            onClick={() => pick(row.id)}
          >
            <span>{describe(db, row, fmt)}</span>
            {row.id === id && <Icon name="check" />}
          </button>
        ))}
        {!rows.length && <p className="empty">Nothing to link.</p>}
      </div>
    </>
  )
}

export function Payment({ b, item, back, onPaid }) {
  const { db, items, time, today, save, close, error, fmt, prefs } = useApp()
  const [value, setValue] = useState(toInput(item.amount ?? b.amount))
  const [date, setDate] = useState(today)
  const [fields, setFields] = useState({ cat: b.cat, level: b.level })
  const [linking, setLinking] = useState(false)
  const [linkId, setLinkId] = useState('')
  const [separate, setSeparate] = useState(false)
  const [message, setMessage] = useState('')
  const amount = parseAmount(value)
  const refill = b.interval === null
  const next = items.find((other) => other.b.id === b.id && other.original > item.original)
  const matches = likelyMatches(db, item, amount, date)
  const share = allowance(db, today, dayIsOver(db, today, time))
  const planned = share?.bills.some((other) => other.key === item.key) && amount === item.amount && share.free >= 0

  function clear() {
    setMessage('')
    setSeparate(false)
  }
  function submit(event) {
    event.preventDefault()
    if (linking && !linkId) return setMessage('Choose the expense first.')
    if (!linking && !amount) return setMessage('Enter what you paid.')
    if (!linking && matches.length && !separate) return setSeparate(true)
    try {
      const next = recordBill(db, item, { ...fields, time, date, amount }, today, linking ? linkId : null)
      const command = billCommand(b, 'payments', {
        original: item.original,
        ...(linking ? { existingEntryId: linkId } : { ...fields, time, date, amount, separate }),
      })
      const message = b.name + (linking ? ' linked.' : refill ? ' refill recorded.' : ' marked as paid.')
      if (!save(next, message, command)) return
      close(back ? 99 : 1)
      onPaid?.()
    } catch (failure) {
      setMessage(failure.message)
    }
  }

  return (
    <Dialog
      title={(refill ? 'Record a refill of ' : 'Mark as paid: ') + b.name}
      header={
        <BillHead
          {...{ b, back }}
          text={item.due ? 'Due ' + label(item.due, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Refill'}
        />
      }
    >
      <form className="form" onSubmit={submit} onChange={clear}>
        {linking ? (
          <LinkExisting matches={matches} id={linkId} pick={setLinkId} />
        ) : (
          <>
            <label className="big-amount bill-amount" data-long={value.length > 7 || undefined}>
              <span aria-hidden="true">₹</span>
              <input
                aria-label="Amount paid"
                data-focus={amount ? undefined : ''}
                type={prefs.hidden ? 'password' : 'text'}
                inputMode="decimal"
                autoComplete="off"
                maxLength={13}
                placeholder="0"
                value={value}
                style={{ width: `${Math.max(1, value.length) * 0.62 + 0.15}em` }}
                onChange={(event) => setValue(event.target.value.replace(/[,\s₹]/g, ''))}
              />
            </label>
            {(item.estimate || refill) && <p className="centred">Check the real cost before you save.</p>}
            <DayStepper label="Paid on" day={date} max={today} change={setDate} />
            <details className="options">
              <summary>
                Category
                <Icon name="plus" />
              </summary>
              <BillChoices b={{ ...b, ...fields }} change={(patch) => setFields({ ...fields, ...patch })} />
            </details>
            {planned && datePart(date) === datePart(today) && (
              <p>Your {fmt(share.daily)} a day stays the same. This money was already set aside.</p>
            )}
            {next && <p>The next one is due {fullDate(next.due)}.</p>}
            {matches.length > 0 && (
              <p className="warning-box">
                This may already be recorded: {describe(db, matches[0], fmt)}. Link it, or save a separate payment.
              </p>
            )}
          </>
        )}
        <div className="commit">
          <FormError>{message || error}</FormError>
          <button className="btn primary large" disabled={linking && !linkId}>
            <Icon name="check" size={21} weight={2.2} />
            {linking
              ? 'Link this expense'
              : separate
                ? 'Save a separate payment'
                : refill
                  ? 'Record the refill'
                  : amount
                    ? `Mark ${fmt(amount)} as paid`
                    : 'Mark as paid'}
          </button>
          <button
            type="button"
            className="text-button centred"
            onClick={() => {
              setLinking(!linking)
              clear()
            }}
          >
            {linking ? 'Back to payment' : 'I already added this expense'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

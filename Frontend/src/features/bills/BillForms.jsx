import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Segments } from '../../components/controls.jsx'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  amend,
  cadence,
  fullDate,
  likelyMatches,
  recordBill,
  retire,
  rule,
  slot,
  successor,
  templates,
  validDate,
} from '../../domain/bills.js'
import {
  advance,
  datePart,
  dayOf,
  label,
  levels,
  parseAmount,
  shift,
  toInput,
} from '../../domain/model.js'
import { BillIcon } from './BillStrip.jsx'

function BillFields({ b, change }) {
  const { db } = useApp()
  return (
    <div className="form-grid">
      <Field label="Category">
        <select value={b.cat || ''} onChange={(e) => change({ cat: e.target.value })}>
          <option value="">
            {b.template === 7 ? b.name || 'Bill name' : templates[b.template]} (automatic)
          </option>
          {db.cats
            .filter((c) => !c.archived || b.cat === c.id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Priority">
        <select value={b.level} onChange={(e) => change({ level: +e.target.value })}>
          {levels.map((l, i) => (
            <option key={l} value={i}>
              {l}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

export function Editor({ modal, back }) {
  const { db, today, save, close, error, items, fmt, open } = useApp()
  const { item, b: previous, row } = modal
  const [b, set] = useState(() => {
    if (modal.draft) return modal.draft
    if (previous)
      return {
        ...previous,
        start: item?.original || previous.start,
        anchor: previous.anchor || +previous.start?.slice(-2) || null,
      }
    if (row)
      return {
        ...rule(),
        name: row.note || db.cats.find((c) => c.id === row.cat)?.name,
        amount: row.amount,
        level: row.level,
        cat: row.cat,
        start: dayOf(advance(datePart(row.date), 1), +row.date.slice(-2)),
        anchor: +row.date.slice(-2),
      }
    return null
  })
  const [raw, amount] = useState(toInput(b?.amount))
  const [message, warn] = useState('')
  const [custom, setCustom] = useState(b?.interval > 3)
  function change(values) {
    set({ ...b, ...values })
    warn('')
  }
  const refill = b?.interval === null
  const dates =
    b && !refill && Number.isInteger(b.interval) && b.interval >= 0
      ? [0, 1, 2].map((i) => slot(b, i)).filter(Boolean)
      : []
  function submit(e) {
    e.preventDefault()
    if (!b.name.trim()) return warn('Enter a bill name.')
    if (custom && (!Number.isSafeInteger(b.interval) || b.interval < 1))
      return warn('Repeat every whole number of months, starting at 1.')
    if (!refill && (!dates.length || !validDate(b.start)))
      return warn('Check the due date and optional end date.')
    if ((raw || !b.variable) && !parseAmount(raw))
      return warn('Enter a positive amount with up to two decimal places.')
    if (
      previous &&
      JSON.stringify(previous) !== JSON.stringify(db.bills.find((t) => t.id === previous.id))
    )
      return warn('This schedule changed. Close and reopen it before making changes.')
    if (previous?.status === 'ended') return warn('This schedule has ended.')
    const clean = {
      ...b,
      start: refill ? '' : b.start,
      end: !b.interval ? '' : b.end || '',
      lead: refill ? null : b.lead,
      name: b.name.trim(),
      amount: parseAmount(raw),
    }
    const next = previous
      ? successor(db, previous, today, clean, item?.original)
      : { ...db, bills: [...db.bills, clean] }
    if (modal.onReview) return modal.onReview(clean)
    if (save(next, clean.name + ' schedule saved.')) close(99)
  }
  return (
    <Dialog title={previous ? 'Edit schedule' : 'Add bill'} back={back}>
      {!b ? (
        <>
          {modal.fromEntry && items.length > 0 && (
            <>
              <h3>Record a payment</h3>
              {items.slice(0, 3).map((t) => (
                <button
                  key={t.key}
                  className="bill-row"
                  onClick={() => open('payment', { item: t, b: t.b })}
                >
                  <BillIcon b={t.b} />
                  <span>
                    <strong>{t.b.name}</strong>
                    <small>Due {fullDate(t.due)}</small>
                  </span>
                  <strong>
                    {t.amount ? fmt(t.amount) + (t.estimate ? ' estimate' : '') : 'Amount pending'}
                  </strong>
                  <Icon name="right" />
                </button>
              ))}
              <hr />
            </>
          )}
          {modal.describe}
          <h3>Schedule a bill</h3>
          <div className="templates">
            {templates.map((t, i) => (
              <button key={t} onClick={() => set({ ...rule(i), start: shift(today, 1) })}>
                <BillIcon b={{ template: i }} />
                {t}
              </button>
            ))}
          </div>
          <p className="caption">Choose a starting point. You can change every detail.</p>
        </>
      ) : (
        <form className="form bill-form schedule-form" onSubmit={submit}>
          {previous && (
            <p>
              Replace{' '}
              {item ? 'the ' + fullDate(item.original) + ' and later unpaid dates' : 'future dates'}.
              Earlier bills and recorded payments stay in history.
            </p>
          )}
          <Field label="Bill name">
            <input value={b.name} maxLength={80} onChange={(e) => change({ name: e.target.value })} />
          </Field>
          <div className="form-grid">
            {!refill && (
              <Field label="First due date">
                <input
                  type="date"
                  value={b.start}
                  max="9998-12-31"
                  onChange={(e) => change({ start: e.target.value, anchor: null })}
                />
              </Field>
            )}
            <Field label="Repeat">
              <select
                value={custom ? 'custom' : (b.interval ?? 'refill')}
                onChange={(e) => {
                  const v = e.target.value
                  setCustom(v === 'custom')
                  change({
                    interval: v === 'custom' ? 4 : v === 'refill' ? null : +v,
                    variable: v === 'refill' || b.variable,
                    start: b.start || today,
                  })
                }}
              >
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {cadence(n)}
                  </option>
                ))}
                <option value="custom">Custom</option>
                <option value="0">Once</option>
                <option value="refill">When I refill</option>
              </select>
            </Field>
          </div>
          {custom && (
            <Field label="Repeat every (months)">
              <input
                type="number"
                min="1"
                step="1"
                required
                value={b.interval || ''}
                onChange={(e) => change({ interval: +e.target.value })}
              />
            </Field>
          )}
          {dates.length > 0 && (
            <div className="paper date-preview">
              <small>{dates.length === 3 ? 'Next three bills' : 'Upcoming dates'}</small>
              <div>
                {dates.map((day, i) => (
                  <span key={day}>
                    {i > 0 && <Icon name="arrow" size={15} />}
                    <strong>{label(day)}</strong>
                    {(i === dates.length - 1 || day.slice(0, 4) !== dates[i + 1]?.slice(0, 4)) && (
                      <small>{day.slice(0, 4)}</small>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
          {!refill && (
            <Segments
              values={['Fixed amount', 'Amount varies']}
              value={b.variable ? 'Amount varies' : 'Fixed amount'}
              select={(v) => change({ variable: v === 'Amount varies' })}
              label="Amount type"
            />
          )}
          <Field
            label={refill ? 'Usual cost (optional)' : b.variable ? 'Estimate (optional)' : 'Amount'}
          >
            <AmountInput label="Bill amount" value={raw} change={amount} />
          </Field>
          <details className="options">
            <summary>
              More options
              <small>
                {db.cats.find((c) => c.id === b.cat)?.name || 'Automatic category'} · {levels[b.level]} ·{' '}
                {refill || b.lead == null
                  ? 'No reminder'
                  : b.lead
                    ? b.lead + ' days before'
                    : 'On due date'}
                {b.end && b.interval ? ' · Until ' + fullDate(b.end) : ''}
              </small>
            </summary>
            <div className="form">
              <BillFields b={b} change={change} />
              {!refill && (
                <Field label="In-app reminder" hint="Shown while MoneyManager is open.">
                  <select
                    value={b.lead ?? 'off'}
                    onChange={(e) => change({ lead: e.target.value === 'off' ? null : +e.target.value })}
                  >
                    <option value="off">Off</option>
                    {[0, 1, 2, 3, 5, 7, 14, 30].map((i) => (
                      <option key={i} value={i}>
                        {i ? i + ' day' + (i === 1 ? '' : 's') + ' before' : 'On due date'}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {!!b.interval && (
                <Field label="End date (optional)">
                  <input
                    type="date"
                    value={b.end || ''}
                    onChange={(e) => change({ end: e.target.value })}
                  />
                </Field>
              )}
              <Field label="Notes">
                <input
                  value={b.notes || ''}
                  maxLength={200}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              </Field>
            </div>
          </details>
          <div className="commit">
            <FormError>{message || error}</FormError>
            <small>No expense will be added until you record payment.</small>
            <button className="btn primary">{modal.onReview ? 'Use these details' : 'Save schedule'}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function Payment({ b, item, back }) {
  const { db, items, demo, now, today, open, save, close, error, fmt } = useApp()
  const [raw, setRaw] = useState(toInput(item.amount ?? b.amount))
  const [date, setDate] = useState(today)
  const [fields, setFields] = useState({ cat: b.cat, level: b.level })
  const [link, choose] = useState(false)
  const [search, query] = useState('')
  const [id, pick] = useState('')
  const [confirmed, confirm] = useState(false)
  const [message, warn] = useState('')
  const next = items.find((t) => t.b.id === b.id && t.original > item.original)
  const matches = likelyMatches(db, item, parseAmount(raw), date)
  const available = db.rows
    .filter((r) => r.type === 'expense' && !r.bill)
    .sort(
      (a, b) => Number(matches.includes(b)) - Number(matches.includes(a)) || b.date.localeCompare(a.date)
    )
  const title = (r) =>
    [r.note, db.cats.find((c) => c.id === r.cat)?.name, fullDate(r.date), fmt(r.amount)]
      .filter(Boolean)
      .join(' · ')
  const existing = available.find((r) => r.id === id)
  const refill = b.interval === null
  function submit(e) {
    e.preventDefault()
    if (link && !existing) return warn('Select the original purchase first.')
    if (!link && !parseAmount(raw)) return warn('Enter the amount actually paid.')
    if (!link && matches.length && !confirmed) {
      confirm(true)
      return
    }
    try {
      const result = recordBill(
        db,
        item,
        { ...fields, time: demo ? '21:30' : now.slice(11, 16), date, amount: parseAmount(raw) },
        today,
        link ? id : null
      )
      if (save(result, b.name + (link ? ' linked.' : ' payment recorded.'))) close(99)
    } catch (e) {
      warn(e.message)
    }
  }
  return (
    <Dialog
      title={link ? 'Link existing expense' : refill ? 'Record refill' : 'Record payment'}
      back={back}
    >
      <form
        className="form bill-form payment-form"
        onSubmit={submit}
        onChange={() => {
          warn('')
          confirm(false)
        }}
      >
        {link && <Identity b={b} item={item} />}
        {link ? (
          <>
            <p>
              Keep the original date, amount and category. This counts as a bill and leaves everyday
              spending. Cash and total expenses stay the same.
            </p>
            <input
              type="search"
              placeholder="Name, date or amount"
              aria-label="Find expense"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <div className="link-list">
              {available
                .filter((r) =>
                  (title(r) + ' ' + r.date + ' ' + r.amount / 100)
                    .toLowerCase()
                    .includes(search.toLowerCase())
                )
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="choice"
                    aria-pressed={r.id === id}
                    onClick={() => pick(r.id)}
                  >
                    {title(r)}
                    {r.id === id && <Icon name="check" />}
                  </button>
                ))}
            </div>
            {existing ? (
              <strong>{title(existing)}</strong>
            ) : (
              !available.length && <p>No unlinked expenses.</p>
            )}
          </>
        ) : (
          <>
            <div className="paper payment-focus">
              <Identity b={b} item={item} />
              <Field
                label="Amount paid"
                hint={item.estimate || refill ? 'Confirm the actual cost before recording.' : ''}
              >
                <AmountInput label="Amount paid" value={raw} change={setRaw} />
              </Field>
            </div>
            <Field label="Paid on">
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <BillFields b={{ ...b, ...fields }} change={(patch) => setFields({ ...fields, ...patch })} />
            {next && (
              <div className="insight-strip">
                <Icon name="calendar" />
                <span>
                  Next bill due {fullDate(next.due)}
                  <small>The original schedule stays in place.</small>
                </span>
              </div>
            )}
            {matches.length > 0 && (
              <div className="warning-box">
                Possible match · {title(matches[0])}. Link it below or confirm a separate purchase.
              </div>
            )}
          </>
        )}
        <div className="commit">
          <FormError>{message || error}</FormError>
          {!link && <small>This saves an expense. No money will be sent.</small>}
          <button className="btn primary" disabled={link && !existing}>
            {link
              ? 'Confirm link'
              : confirmed
                ? 'Record separate expense'
                : parseAmount(raw)
                  ? 'Record ' + fmt(parseAmount(raw))
                  : 'Record payment'}
          </button>
          <div className="between">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                choose(!link)
                warn('')
              }}
            >
              {link ? 'Back to payment' : 'Link existing expense'}
            </button>
            {!link && !refill && !back && (
              <button type="button" className="text-button" onClick={() => open('bill', { b, item })}>
                Bill details
              </button>
            )}
          </div>
        </div>
      </form>
    </Dialog>
  )
}

export function Invoice({ b, item, title }) {
  const { today, db, save, error, close } = useApp()
  const invoice = title.startsWith('Update')
  const move = title.startsWith('Reschedule')
  const resume = title === 'Resume'
  const [date, set] = useState(move ? item.due : today)
  const [amount, input] = useState(toInput(item?.amount))
  const [message, warn] = useState('')
  const text = invoice
    ? 'This replaces the expected amount for this date only. No expense will be recorded.'
    : move
      ? 'Only this due date moves. The other dates stay as scheduled.'
      : resume
        ? 'Start a new cycle. No bills are created for the paused period.'
        : title.startsWith('Skip')
          ? 'Remove this date only. No expense will be recorded.'
          : 'Stop future dates. Outstanding bills through today and past payments stay visible.'
  function submit(e) {
    e.preventDefault()
    const dated = move || (resume && b.interval !== null)
    if (dated && (!validDate(date) || (resume && (date < today || (b.end && date > b.end)))))
      return warn('Choose a valid date within the schedule.')
    if (invoice && !parseAmount(amount)) return warn('Enter a positive amount.')
    const next = invoice
      ? amend(db, item, { amount: parseAmount(amount) })
      : move
        ? amend(db, item, { due: date, dismissed: false })
        : resume
          ? successor(db, b, today, { start: b.interval === null ? '' : date, anchor: null })
          : title.startsWith('Skip')
            ? amend(db, item, { skip: true })
            : retire(db, b, today, title === 'Pause' ? 'paused' : 'ended')
    if (save(next, 'Bill updated.')) close(99)
  }
  return (
    <Dialog title={title} back>
      <form className="form" onSubmit={submit}>
        <Identity b={b} item={item} />
        <p>{text}</p>
        {invoice && <AmountInput label="Invoice amount" value={amount} change={input} />}
        {(move || (resume && b.interval !== null)) && (
          <Field label={resume ? 'Resume on' : 'New due date'}>
            <input
              type="date"
              min={resume ? today : undefined}
              value={date}
              onChange={(e) => set(e.target.value)}
            />
          </Field>
        )}
        <FormError>{message || error}</FormError>
        <button className="btn primary">{title}</button>
      </form>
    </Dialog>
  )
}

export function Identity({ b, item }) {
  return (
    <div className="identity">
      <BillIcon b={b} />
      <h2>{b.name}</h2>
      <p>
        {item?.due ? 'Due ' + fullDate(item.due) + ' · ' : ''}
        {cadence(b.interval)}
      </p>
    </div>
  )
}

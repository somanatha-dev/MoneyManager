import { useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { Field, FormError } from '../../components/fields.jsx'
import { fullDate, slot, successor, validDate } from '../../domain/bills.js'
import { effective, money, parseAmount, summary, toInput, upsert } from '../../domain/model.js'
import { EntryRows } from './EntryRows.jsx'
import { Amount, Metric } from './figures.jsx'
import { batch, billDrafts, next, projection, readEntries, setupValues, start, today } from './sample.js'
import { ScheduleRows } from './ScheduleRows.jsx'

export function Proposal({ modal }) {
  const { db, save, close, assist, prefs, error } = useApp()
  const { proposal: p, id } = modal
  const { kind, input = '', sample } = p
  const data = summary(db, start, today)
  const expected = effective(db.rates, next)
  const plan = effective(db.plans, next)
  const [fields, setFields] = useState(() =>
    kind === 'setup'
      ? setupValues(input)
      : {
          title: p.title || 'Laptop',
          target: p.target ?? '80000',
          payment: p.payment ?? '5000',
          amount: p.amount ?? '5000',
          saving:
            p.saving ??
            toInput((db.goals || []).reduce((n, g) => n + g.payment, 0) + (db.setup?.saving || 0)),
          limit: toInput(plan.budget),
          reserve: toInput(plan.fixed || 0),
        }
  )
  const [rows, setRows] = useState(() => {
    if (kind === 'entries')
      return readEntries(input, db, prefs.categoryHints ? assist.rules : {}).map((r) => ({
        ...r,
        ...(sample === 'receipt' ? { note: 'Farm market' } : {}),
        ...(!prefs.categoryHints ? { cat: '', link: null } : {}),
      }))
    if (kind === 'bills') return p.rows || billDrafts(input)
    return []
  })
  const [err, warn] = useState('')
  const lock = useRef(false)
  const [allow, accept] = useState(false)
  function clear() {
    warn('')
    accept(false)
  }
  function change(key, value) {
    clear()
    setFields({ ...fields, [key]: value })
  }
  const amount = (key, label) => (
    <Amount label={label} value={fields[key]} change={(v) => change(key, v)} />
  )
  const num = (k) => parseAmount(fields[k] || '')
  const target = num('target'),
    payment = num('payment'),
    limit = num('limit'),
    reserve = num('reserve')
  const payahead = projection(db, data.cash, num('amount') || 0, num('saving') || 0)
  const allocations = (num('rent') || 0) + (num('food') || 0) + (num('wifi') || 0)
  const goalTotal = (db.goals || []).reduce((v, g) => v + g.payment, 0) + (db.setup?.saving || 0)
  const gap = (expected.salary || 0) - (limit || 0) - goalTotal
  function confirm() {
    if (lock.current || db.confirmed?.includes(id)) return
    let result = { ...db }
    try {
      if (kind === 'entries') {
        if (!rows.length) throw Error('Add at least one entry.')
        result = batch(db, rows, allow)
      } else if (kind === 'bills') {
        if (!rows.length) throw Error('Check the interval. Try monthly, one-time or refill schedules.')
        for (const b of rows) {
          if (b.interval !== null && (!validDate(b.start) || !slot(b, 0)))
            throw Error('Enter a first due date for ' + b.name + '.')
          if (!b.variable && !b.amount) throw Error('Set the fixed amount.')
          const old = result.bills.find(
            (x) => x.status !== 'ended' && x.name.toLowerCase() === b.name.toLowerCase()
          )
          if (old && b.replace !== old.id)
            throw Error('Review the existing ' + b.name + ' schedule or remove it here.')
          const clean = { ...b }
          delete clean.replace
          result = old
            ? successor(result, old, today, clean, today)
            : { ...result, bills: [...result.bills, clean] }
        }
      } else if (kind === 'goal') {
        if (!target || !payment || !fields.title.trim())
          throw Error('Name the goal and enter positive amounts.')
        result.goals = [...(db.goals || []), { id, title: fields.title, target, payment, saved: 0 }]
      } else if (kind === 'budget') {
        if (limit == null || reserve == null || reserve > limit)
          throw Error('Enter a valid limit and a reserve within that limit.')
        result.plans = upsert(db.plans, { ...plan, since: next, budget: limit, fixed: reserve })
      } else if (kind === 'setup') {
        if (
          !Object.values(fields).some(Boolean) ||
          Object.keys(fields).some((k) => fields[k] && num(k) == null)
        )
          throw Error('Check the amounts or remove unused lines.')
        if (num('salary'))
          result.rates = upsert(db.rates, {
            ...expected,
            since: next,
            salary: num('salary'),
            payday: expected.payday || 1,
          })
        if (fields.rent || fields.food || fields.wifi)
          result.plans = upsert(db.plans, {
            since: next,
            budget: allocations,
            fixed: (num('rent') || 0) + (num('wifi') || 0),
          })
        result.setup = Object.fromEntries(Object.keys(fields).map((k) => [k, num(k)]))
      } else if (kind === 'purchase') {
        if (!num('amount') || num('saving') == null || !payahead)
          throw Error('Enter the price, savings and a payday in Plan.')
        result.scenario = { price: num('amount'), saving: num('saving') }
      } else throw Error('Try a different example.')
      result.confirmed = [...(db.confirmed || []), id]
      if (save(result, 'Confirmed in preview.')) {
        lock.current = true
        close(99)
      }
    } catch (e) {
      warn(e.message)
      accept(e.message.startsWith('Possible duplicate'))
    }
  }
  return (
    <div className="form ai-form">
      <p>Sample data on 27 Dec 2026. No money moves.</p>
      {kind === 'goal' && (
        <>
          <Field label="Goal name">
            <input
              value={fields.title}
              maxLength={50}
              onChange={(e) => change('title', e.target.value)}
            />
          </Field>
          <div className="form-grid">
            {amount('target', 'Target')}
            {amount('payment', 'Monthly saving')}
          </div>
          {!!target && !!payment && (
            <div className="ai-highlight">
              <strong>{Math.ceil(target / payment)} contributions</strong>
              <p>From ₹0, with no interest. Final contribution {money(target % payment || payment)}.</p>
            </div>
          )}
        </>
      )}
      {kind === 'budget' && (
        <>
          <h3 className="heading small">January 2027</h3>
          <Metric label="Current monthly limit" value={data.budget} />
          <Metric label="Current reserve" value={data.reserved} />
          {amount('limit', 'Proposed expense limit')}
          {amount('reserve', 'Bill reserve within limit')}
          {limit != null && reserve != null && (
            <>
              <Metric label="Everyday allocation" value={limit - reserve} />
              <Metric label="Expected salary" value={expected.salary} />
              <Metric label="Savings commitments" value={goalTotal} />
              {expected.salary ? (
                <Metric label={gap < 0 ? 'Funding gap' : 'Unallocated salary'} value={Math.abs(gap)} />
              ) : (
                <small>No salary plan. Funding is unknown.</small>
              )}
            </>
          )}
        </>
      )}
      {kind === 'purchase' && (
        <>
          {amount('amount', 'Purchase price')}
          {amount('saving', 'Savings to set aside')}
          {payahead && num('amount') != null && num('saving') != null ? (
            <>
              <h3 className="heading small">Before {fullDate(payahead.payday)}</h3>
              <Metric label="Cash now" value={data.cash} />
              <Metric label="Known bills" value={-payahead.fixed} />
              <Metric label="Bill estimates" value={-payahead.estimates} />
              <Metric label="Loan payments due" value={-payahead.loan} />
              <div className="ai-highlight">
                <small>{payahead.left < 0 ? 'Projected shortfall' : 'Estimated remainder'}</small>
                <strong>{money(Math.abs(payahead.left))}</strong>
              </div>
              <p>
                {payahead.pending} pending amounts excluded. Assumes the purchase and savings come out
                before salary. Other spending and unplanned costs could lower the result.
              </p>
            </>
          ) : (
            <p>Check the inputs and set a salary date in Plan first.</p>
          )}
        </>
      )}
      {kind === 'setup' && (
        <>
          <p>
            January plan only. Review the suggested amounts or clear a line to skip it. Salary is
            expected on day {expected.payday || 1}. This does not record salary, schedule payments or set
            opening cash.
          </p>
          {Object.entries({
            salary: 'Expected monthly salary',
            rent: 'Rent',
            food: 'Food',
            wifi: 'Wi-Fi',
            saving: 'Savings target',
          }).map(([k, title]) => (
            <div key={k} className="ai-clearable">
              {amount(k, title)}
              <button type="button" className="text-button" onClick={() => change(k, '')}>
                Clear
              </button>
            </div>
          ))}
          <Metric label="Planned expenses" value={allocations} />
          {!!num('salary') && (
            <Metric
              label="Remaining after savings"
              value={num('salary') - allocations - (num('saving') || 0)}
            />
          )}
        </>
      )}
      {kind === 'entries' && (
        <EntryRows
          rows={rows}
          set={(v) => {
            clear()
            setRows(v)
          }}
          receipt={sample === 'receipt'}
        />
      )}
      {kind === 'bills' && (
        <ScheduleRows
          rows={rows}
          set={(v) => {
            clear()
            setRows(v)
          }}
        />
      )}
      <div className="commit">
        <FormError>{err || error}</FormError>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => close()}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={confirm}>
            {allow ? 'Confirm duplicate' : kind === 'purchase' ? 'Save scenario' : 'Confirm in preview'}
          </button>
        </div>
      </div>
    </div>
  )
}

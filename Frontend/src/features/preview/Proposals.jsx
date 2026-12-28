import { useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  effective,
  levels,
  money,
  parseAmount,
  sum,
  toInput,
  uid,
  upsert,
  summary,
} from '../../domain/model.js'
import { cadence, fullDate, slot, validDate, successor } from '../../domain/bills.js'
import {
  matches,
  candidates,
  batch,
  billDrafts,
  matchBill,
  next,
  projection,
  readEntries,
  setupValues,
  today,
  start,
} from './sample.js'
import { examples } from './answers.js'

function Amount({ label, value, change }) {
  return (
    <Field label={label}>
      <input
        value={value}
        inputMode="decimal"
        autoComplete="off"
        placeholder="₹"
        onChange={(e) => change(e.target.value.replaceAll(',', ''))}
      />
    </Field>
  )
}
function Metric({ label, value }) {
  return (
    <div className="ai-metric">
      <span>{label}</span>
      <strong>{value == null ? 'Not set' : money(value)}</strong>
    </div>
  )
}
const defaults = { entries: 11, bills: 9, setup: 10 }
export function Describe({ kind }) {
  const {
    assist: { panel },
    close,
    open,
  } = useApp()
  const [text, edit] = useState('')
  const [error, warn] = useState('')
  const options =
    kind === 'entries'
      ? [examples[11], 'Received salary of ₹40,000', 'Paid ₹9,500 rent and ₹799 for Wi-Fi']
      : [examples[defaults[kind]]]
  function review() {
    if (kind === 'bills' && /\b(weekly|daily|fortnightly|weeks?|days?)\b/i.test(text))
      return warn(
        'This preview supports calendar months, one-time bills and refills. Choose a different interval.'
      )
    if (
      !text.trim() ||
      (kind === 'bills' && !billDrafts(text).length) ||
      (kind === 'setup' && !/earn|salary/i.test(text))
    )
      return warn('Try one of the examples below or edit your sentence.')
    panel('proposal', { proposal: { kind, input: text }, id: uid(), nested: true })
  }
  return (
    <div className="form ai-form">
      <p>English sample · Today is 27 Dec 2026. Use fictional details only.</p>
      <Field label="Description">
        <textarea
          data-focus=""
          rows={4}
          value={text}
          onChange={(e) => {
            edit(e.target.value)
            warn('')
          }}
        />
      </Field>
      <FormError>{error}</FormError>
      <button className="btn primary" onClick={review}>
        {error ? 'Retry' : 'Review'}
      </button>
      <div className="ai-examples">
        {options.map((q) => (
          <button key={q} onClick={() => edit(q)}>
            {q}
            <Icon name="arrow" />
          </button>
        ))}
      </div>
      {kind === 'entries' && (
        <details>
          <summary>Try a sample transcript, receipt or statement</summary>
          <div className="ai-examples">
            {[
              ['Voice transcript', 'Paid ₹65 for breakfast today', 'voice'],
              ['Market receipt', '₹350 groceries yesterday', 'receipt'],
              [
                'Statement',
                '₹120 lunch today\n₹220 auto yesterday\nReceived ₹900 other income',
                'statement',
              ],
            ].map(([title, input, sample]) => (
              <button
                key={sample}
                onClick={() =>
                  sample === 'voice'
                    ? edit(input)
                    : panel('proposal', { id: uid(), nested: true, proposal: { kind, input, sample } })
                }
              >
                {title}
                <Icon name="right" />
              </button>
            ))}
          </div>
        </details>
      )}
      <button className="text-button" onClick={() => (kind === 'setup' ? open('setup') : close())}>
        Continue manually <Icon name="right" />
      </button>
    </div>
  )
}

function EntryRows({ rows, set, receipt }) {
  const { db } = useApp()
  const [lines, update] = useState(['200', '150'])
  const [merchant, name] = useState('Farm market')
  const receiptTotal = lines.reduce((n, s) => n + (parseAmount(s) || 0), 0)
  function change(key, patch) {
    set(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }
  const valid = rows.map((r) => ({ ...r, amount: r.existingId ? 0 : parseAmount(r.raw) || 0 }))
  return (
    <>
      {receipt && rows.length > 0 && (
        <div className="ai-box">
          <Field label="Merchant">
            <input
              value={merchant}
              onChange={(e) => {
                name(e.target.value)
                change(rows[0].key, { note: e.target.value })
              }}
            />
          </Field>
          <div className="ai-fields">
            {lines.map((v, i) => (
              <Amount
                key={i}
                label={i ? 'Rice' : 'Vegetables'}
                value={v}
                change={(value) => {
                  const list = lines.map((x, j) => (i === j ? value : x))
                  update(list)
                  change(rows[0].key, {
                    raw: toInput(list.reduce((n, s) => n + (parseAmount(s) || 0), 0)),
                  })
                }}
              />
            ))}
          </div>
          <small>
            Line items · {money(receiptTotal)}
            {receiptTotal !== parseAmount(rows[0].raw) ? ' · Check receipt total' : ''}
          </small>
        </div>
      )}
      {rows.map((r, i) => {
        const item = matchBill(r, db)
        const edit = (p) => change(r.key, { existingId: null, createNew: false, ...p })
        const found = candidates(r, db, item)
        const duplicate = matches(r, db.rows)
        return (
          <section className="ai-box" key={r.key}>
            <div className="between">
              <h3>Entry {i + 1}</h3>
              <button
                type="button"
                className="text-button"
                onClick={() => set(rows.filter((x) => x !== r))}
              >
                Remove
              </button>
            </div>
            <Field label="Description">
              <input
                maxLength={100}
                value={r.note}
                onChange={(e) => edit({ note: e.target.value, link: null })}
              />
            </Field>
            <div className="ai-fields">
              <Field label="Type">
                <select value={r.type} onChange={(e) => edit({ type: e.target.value, link: null })}>
                  <option value="expense">Expense</option>
                  <option value="salary">Salary</option>
                  <option value="income">Other income</option>
                </select>
              </Field>
              <Amount label="Amount" value={r.raw} change={(raw) => edit({ raw })} />
            </div>
            <Field label="Date">
              <input
                type="date"
                value={r.date}
                max={today}
                onChange={(e) => edit({ date: e.target.value })}
              />
            </Field>
            {r.type === 'expense' && (
              <>
                {item && (
                  <Field label={'Match · ' + item.b.name + ' due ' + fullDate(item.due)}>
                    <select
                      value={r.link == null ? '' : r.link ? 'link' : 'separate'}
                      onChange={(e) => edit({ link: e.target.value === 'link' })}
                    >
                      <option value="" disabled>
                        Choose
                      </option>
                      <option value="link">Link this payment</option>
                      <option value="separate">Separate expense</option>
                    </select>
                  </Field>
                )}
                {!!found.length && (
                  <Field label="Matching expense · same date and amount">
                    <select
                      value={r.existingId || (r.createNew ? 'create' : '')}
                      onChange={(e) =>
                        edit(
                          e.target.value === 'create'
                            ? { createNew: true }
                            : { existingId: e.target.value }
                        )
                      }
                    >
                      <option value="" disabled>
                        Review possible duplicate
                      </option>
                      {found.map((t) => (
                        <option key={t.id} value={t.id}>
                          Link existing · {t.note || t.time} · {money(t.amount)}
                        </option>
                      ))}
                      <option value="create">Add a different payment</option>
                    </select>
                  </Field>
                )}
                {r.existingId ? (
                  <small>Keep the original category and priority. No additional expense.</small>
                ) : (
                  <div className="ai-fields">
                    <Field label="Category">
                      <select value={r.cat} onChange={(e) => edit({ cat: e.target.value })}>
                        <option value="">{item && r.link ? 'Bill category' : 'Choose'}</option>
                        {db.cats
                          .filter((c) => !c.archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Priority">
                      <select value={r.level} onChange={(e) => edit({ level: e.target.value })}>
                        <option value="">Choose</option>
                        {levels.map((l, j) => (
                          <option key={l} value={j}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                )}
              </>
            )}
            {!found.length && !!duplicate.length && (
              <small>
                Already recorded · {duplicate.map((t) => t.note || t.type).join(', ')}. Check for
                duplicates.
              </small>
            )}
            {r.type === 'salary' &&
              db.rows.some((t) => t.type === 'salary' && t.date.slice(0, 7) === r.date.slice(0, 7)) && (
                <small>
                  Salary already recorded this month. Edit the existing entry or remove this row.
                </small>
              )}
          </section>
        )
      })}
      {!rows.length && <p>No rows left. Go back and edit the sentence.</p>}
      <Metric label="New expenses" value={sum(valid.filter((r) => r.type === 'expense'))} />
      <Metric label="Income" value={sum(valid.filter((r) => r.type !== 'expense'))} />
    </>
  )
}

function ScheduleRows({ rows, set }) {
  const { open, db } = useApp()
  return (
    <>
      <p>Scheduling adds no expenses. Estimates and pending amounts stay separate.</p>
      {rows.map((b) => {
        const existing = db.bills.find(
          (x) => x.status !== 'ended' && x.name.toLowerCase() === b.name.toLowerCase()
        )
        const edit = (patch) => set(rows.map((r) => (r === b ? { ...r, ...patch } : r)))
        const dates = [0, 1, 2].map((i) => slot(b, i)).filter(Boolean)
        return (
          <section className="ai-box" key={b.id}>
            <div className="between">
              <h3>{b.name}</h3>
              <button className="text-button" onClick={() => set(rows.filter((x) => x !== b))}>
                Remove
              </button>
            </div>
            <strong>
              {b.amount ? money(b.amount) + (b.variable ? ' estimate' : ' fixed') : 'Amount pending'} ·{' '}
              {cadence(b.interval)}
            </strong>
            {b.interval !== null && (
              <Field label="First due date">
                <input
                  type="date"
                  value={b.start || ''}
                  onChange={(e) => edit({ start: e.target.value, anchor: null })}
                />
              </Field>
            )}
            <small>
              {dates.length
                ? dates.map(fullDate).join(' → ')
                : b.interval === null
                  ? 'No due date'
                  : 'First date required'}
            </small>
            {existing && (
              <label>
                <input
                  type="checkbox"
                  checked={b.replace === existing.id}
                  onChange={(e) => edit({ replace: e.target.checked ? existing.id : '' })}
                />{' '}
                Already scheduled. Replace future dates for {existing.name}?
              </label>
            )}
            <button
              className="text-button"
              onClick={() =>
                open('addBill', {
                  draft: b,
                  onReview: (clean) => {
                    edit(clean)
                    history.back()
                  },
                })
              }
            >
              Edit schedule <Icon name="edit" />
            </button>
          </section>
        )
      })}
    </>
  )
}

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
      <small>Sample data · 27 Dec 2026 · No money moves</small>
      {kind === 'goal' && (
        <>
          <Field label="Goal name">
            <input
              value={fields.title}
              maxLength={50}
              onChange={(e) => change('title', e.target.value)}
            />
          </Field>
          <div className="ai-fields">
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
          <h3>January 2027</h3>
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
              <h3>Before {fullDate(payahead.payday)}</h3>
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
            <div key={k} className="ai-setup">
              {amount(k, title)}
              <button onClick={() => change(k, '')}>Clear</button>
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
          <button className="btn secondary" onClick={() => close()}>
            Cancel
          </button>
          <button className="btn primary" onClick={confirm}>
            {allow ? 'Confirm duplicate' : kind === 'purchase' ? 'Save scenario' : 'Confirm in preview'}
          </button>
        </div>
      </div>
    </div>
  )
}

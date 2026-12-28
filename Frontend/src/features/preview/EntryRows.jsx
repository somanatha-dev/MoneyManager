import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Field } from '../../components/fields.jsx'
import { fullDate } from '../../domain/bills.js'
import { levels, money, parseAmount, sum, toInput } from '../../domain/model.js'
import { Amount, Metric } from './figures.jsx'
import { candidates, matchBill, matches, today } from './sample.js'

export function EntryRows({ rows, set, receipt }) {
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
          <div className="form-grid">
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
          <small className="note">
            Items add up to {money(receiptTotal)}
            {receiptTotal !== parseAmount(rows[0].raw) ? '. Check the receipt total.' : ''}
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
              <h3 className="heading small">Entry {i + 1}</h3>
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
            <div className="form-grid">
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
                  <Field label={'Matches ' + item.b.name + ', due ' + fullDate(item.due)}>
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
                  <Field label="Same date and amount as">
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
                          Link existing: {t.note || t.time}, {money(t.amount)}
                        </option>
                      ))}
                      <option value="create">Add a different payment</option>
                    </select>
                  </Field>
                )}
                {r.existingId ? (
                  <small className="note">Keep the original category and priority. No additional expense.</small>
                ) : (
                  <div className="form-grid">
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
              <small className="note">
                Already recorded: {duplicate.map((t) => t.note || t.type).join(', ')}. Check for
                duplicates.
              </small>
            )}
            {r.type === 'salary' &&
              db.rows.some((t) => t.type === 'salary' && t.date.slice(0, 7) === r.date.slice(0, 7)) && (
                <small className="note">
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

import { useApp } from '../../app/context.js'
import { Field } from '../../components/fields.jsx'
import { fullDate } from '../../domain/bills.js'
import { levels, money } from '../../domain/model.js'
import { Amount } from './figures.jsx'

/** The categories that can be chosen. An archived one only while it is already chosen. */
export function CategoryOptions({ chosen }) {
  const { db } = useApp()
  return db.cats
    .filter((cat) => !cat.archived || cat.id === chosen)
    .map((cat) => (
      <option key={cat.id} value={cat.id}>
        {cat.name}
      </option>
    ))
}

function BillLink({ row, item, edit }) {
  return (
    <Field label={`Matches ${item.b.name}, due ${fullDate(item.due)}`}>
      <select
        value={row.link == null ? '' : row.link ? 'link' : 'separate'}
        onChange={(event) => edit({ link: event.target.value === 'link' })}
      >
        <option value="" disabled>
          Choose
        </option>
        <option value="link">Link this payment</option>
        <option value="separate">Separate expense</option>
      </select>
    </Field>
  )
}

function KnownPayment({ row, found, edit }) {
  return (
    <Field label="Same date and amount as">
      <select
        value={row.existingId || (row.createNew ? 'create' : '')}
        onChange={(event) => {
          const { value } = event.target
          edit(value === 'create' ? { createNew: true } : { existingId: value })
        }}
      >
        <option value="" disabled>
          Review possible duplicate
        </option>
        {found.map((entry) => (
          <option key={entry.id} value={entry.id}>
            Link existing: {entry.note || entry.time}, {money(entry.amount)}
          </option>
        ))}
        <option value="create">Add a different payment</option>
      </select>
    </Field>
  )
}

/**
 * Entries read from a sentence, to check before they are saved. `look(row)` says what each one is probably about:
 * the bill it pays, the payments already saved for that bill, and what else to say below it.
 */
export function EntryRows({ rows, set, look, today, types, level: levelLabel, children }) {
  const change = (key, patch) => set(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  if (!rows.length) return <p>No rows left. Go back and edit the sentence.</p>
  return rows.map((row, i) => {
    const { item, found = [], note } = look(row)
    // Whatever changes about an entry, the choices below it have to be made again.
    const edit = (patch) => change(row.key, { existingId: null, createNew: false, ...patch })
    return (
      <section className="ai-box" key={row.key}>
        <div className="between">
          <h3 className="heading small">Entry {i + 1}</h3>
          <button type="button" className="text-button" onClick={() => set(rows.filter((other) => other !== row))}>
            Remove
          </button>
        </div>
        <Field label={row.type === 'borrow' ? 'Who lent it' : 'Description'}>
          <input
            maxLength={100}
            value={row.note}
            onChange={(event) => edit({ note: event.target.value, link: null, source: '' })}
          />
        </Field>
        <div className="form-grid">
          <Field label="Type">
            <select value={row.type} onChange={(event) => edit({ type: event.target.value, link: null })}>
              {types.map(([type, name]) => (
                <option key={type} value={type}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Amount label="Amount" value={row.raw} change={(raw) => edit({ raw })} />
        </div>
        <Field label="Date">
          <input type="date" value={row.date} max={today} onChange={(event) => edit({ date: event.target.value })} />
        </Field>
        {item && <BillLink {...{ row, item, edit }} />}
        {found.length > 0 && <KnownPayment {...{ row, found, edit }} />}
        {row.type === 'expense' &&
          (row.existingId ? (
            <small className="note">Keep the original category and priority. No additional expense.</small>
          ) : (
            <div className="form-grid">
              <Field label="Category" hint={row.cat && row.source ? row.source : undefined}>
                <select value={row.cat} onChange={(event) => edit({ cat: event.target.value, source: '' })}>
                  <option value="">{item && row.link ? 'Bill category' : 'Choose'}</option>
                  <CategoryOptions chosen={row.cat} />
                </select>
              </Field>
              <Field label={levelLabel}>
                <select value={row.level} onChange={(event) => edit({ level: event.target.value })}>
                  <option value="">Choose</option>
                  {levels.map((name, index) => (
                    <option key={name} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          ))}
        {children?.(row, edit)}
        {note && <small className="note">{note}</small>}
      </section>
    )
  })
}

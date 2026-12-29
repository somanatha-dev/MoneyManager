import { useApp } from '../../app/context.js'
import { Entries } from '../../components/entries.jsx'
import { entryCount } from '../../components/words.js'
import { evidence } from '../../domain/evidence.js'
import { asFilters } from '../../domain/filters.js'
import { sum } from '../../domain/model.js'

const limit = 60

function List({ rows }) {
  return (
    <>
      <Entries rows={rows.slice(0, limit)} dated />
      {rows.length > limit && <p className="sub">The newest {limit} are shown.</p>}
    </>
  )
}

/** The entries a figure was worked out from, looked up again now. `then` is what they were compared with. */
export function Evidence({ modal }) {
  const { db, fmt, assist, ask, showEntries } = useApp()
  const { filter, then, expected, question, repeat } = modal
  const rows = evidence(db, filter)
  const before = then && evidence(db, then)
  const changed = expected && (expected.count !== rows.length || expected.total !== sum(rows))
  const filters = asFilters(filter)
  return (
    <div className="form ai-form">
      <strong>
        {entryCount(rows.length)}, {fmt(sum(rows))}
      </strong>
      {changed && (
        <p>
          The answer was about {entryCount(expected.count)}, {fmt(expected.total)}. Your entries changed since then.
        </p>
      )}
      <div>
        <List rows={rows} />
      </div>
      {before && (
        <div>
          <h3 className="heading small">
            {before.length ? `Before that: ${fmt(sum(before))}` : 'Nothing before that'}
          </h3>
          {before.length > 0 && <List rows={before} />}
        </div>
      )}
      {repeat && (
        <div className="buttons">
          <button type="button" className="btn" onClick={() => assist.decline(repeat)}>
            Not a bill
          </button>
          <button type="button" className="btn primary" onClick={() => assist.schedule(repeat)}>
            Schedule it
          </button>
        </div>
      )}
      <div className="ai-links">
        {question && (
          <button type="button" className="text-button" onClick={() => ask(question)}>
            Ask about this
          </button>
        )}
        {filters && rows.length > 0 && (
          <button type="button" className="text-button" onClick={() => showEntries(filters)}>
            Open in Activity
          </button>
        )}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CategoryTile, Entries } from '../../components/entries.jsx'
import { Query } from '../../components/fields.jsx'
import { entryCount } from '../../components/words.js'
import { rankCategories } from '../../domain/categories.js'
import { searchFor } from '../../domain/filters.js'
import { findMatches } from '../../domain/model.js'

const limit = 40

export function Search() {
  const { assist, db, today, prefs } = useApp()
  const [query, setQuery] = useState('')
  const text = query.trim()
  // While amounts are hidden, a limit would give them away, so only words are looked for.
  const found = prefs.hidden ? null : searchFor(db, text, today)
  const past = db.rows.filter((row) => row.date <= today)
  const rows = text ? findMatches(past, db, found?.filters || { q: query }, prefs.hidden) : []
  return (
    <div className="form">
      <Query value={query} change={setQuery} focus />
      {text ? (
        <div>
          {assist.search({ text, found, rows })}
          <p className="sub">
            {entryCount(rows.length)}
            {rows.length > limit ? `, the newest ${limit} are shown` : ''}
          </p>
          <Entries rows={rows.slice(0, limit)} dated empty="Nothing matches. Try another word." />
        </div>
      ) : (
        <div>
          <p className="sub">Looks through every month.</p>
          {rankCategories(db)
            .slice(0, 5)
            .map((cat) => (
              <button type="button" className="row" key={cat.id} onClick={() => setQuery(cat.name)}>
                <CategoryTile cat={cat} />
                <span className="row-text">
                  <strong>{cat.name}</strong>
                </span>
                <span className="sub">{entryCount(cat.count)}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

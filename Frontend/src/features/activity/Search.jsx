import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CategoryTile, Entries } from '../../components/entries.jsx'
import { Query } from '../../components/fields.jsx'
import { rankCategories } from '../../domain/categories.js'
import { findMatches } from '../../domain/model.js'

const limit = 40

export function Search() {
  const { db, today, prefs } = useApp()
  const [query, setQuery] = useState('')
  const rows = query.trim()
    ? findMatches(
        db.rows.filter((row) => row.date <= today),
        db,
        { q: query },
        prefs.hidden
      )
    : []
  return (
    <div className="form">
      <Query value={query} change={setQuery} focus />
      {query.trim() ? (
        <div>
          <p className="sub">
            {rows.length === 1 ? '1 entry' : rows.length + ' entries'}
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
                <span className="sub">{cat.count === 1 ? '1 entry' : cat.count + ' entries'}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

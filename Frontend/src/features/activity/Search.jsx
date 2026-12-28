import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Groups } from '../../components/entries.jsx'
import { Query } from '../../components/fields.jsx'
import { findMatches } from '../../domain/model.js'

export function Search() {
  const { db, today, prefs } = useApp()
  const [query, setQuery] = useState('')
  return (
    <div className="form">
      <Query value={query} change={setQuery} focus />
      {query.trim() ? (
        <Groups
          rows={findMatches(
            db.rows.filter((row) => row.date <= today),
            db,
            { q: query },
            prefs.hidden
          )}
        />
      ) : (
        <p className="form-hint">Search across every month in this workspace.</p>
      )}
    </div>
  )
}

import { useDeferredValue, useState } from 'react'
import { View } from 'react-native'
import { RowItem } from '@/components/cards'
import { CategoryTile, Entries } from '@/components/entries'
import { FindField } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { rankCategories } from '@/domain/categories.js'
import { searchFor } from '@/domain/filters.js'
import { findMatches } from '@/domain/model.js'
import { useApp } from '@/state/app'

const limit = 40

export function Search() {
  const { assist, db, today, prefs } = useApp()
  const [query, setQuery] = useState('')
  // Typing stays quick while a long ledger is searched.
  const q = useDeferredValue(query.trim())
  // While amounts are hidden, a limit would give them away, so only words are looked for.
  const found = prefs.hidden ? null : searchFor(db, q, today)
  const past = db.rows.filter((row) => row.date <= today)
  const rows = q ? findMatches(past, db, found?.filters || { q }, prefs.hidden) : []
  return (
    <Sheet
      title="Search"
      tall
      top={<FindField label="Search notes, amounts or categories" value={query} change={setQuery} autoFocus />}
    >
      {q ? (
        <View>
          {assist?.search?.({ text: q, found, rows })}
          <Text kind="sub">
            {rows.length === 1 ? '1 entry' : rows.length + ' entries'}
            {rows.length > limit ? `, the newest ${limit} are shown` : ''}
          </Text>
          <Entries rows={rows.slice(0, limit)} dated empty="Nothing matches. Try another word." />
        </View>
      ) : (
        <View>
          <Text kind="sub">Looks through every month.</Text>
          {rankCategories(db)
            .slice(0, 5)
            .map((cat, i) => (
              <RowItem
                key={cat.id}
                first={!i}
                lead={<CategoryTile cat={cat} />}
                title={cat.name}
                text={cat.count === 1 ? '1 entry' : cat.count + ' entries'}
                arrow
                onPress={() => setQuery(cat.name)}
              />
            ))}
        </View>
      )}
    </Sheet>
  )
}

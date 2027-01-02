import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { keepPlaces, recentCategories } from '../../domain/categories.js'

/** The categories used last, the newest first. None moves while the form is open. */
export function useRecent() {
  const { db } = useApp()
  const now = recentCategories(db).map(({ id }) => id)
  const [before, setBefore] = useState(now)
  const places = keepPlaces(before, now)
  if (places.join() !== before.join()) setBefore(places)
  return places.flatMap((id) => db.cats.find((cat) => cat.id === id) ?? [])
}

import { useState } from 'react'
import { useApp } from '@/state/app'

/** The person a sheet is about. They may be gone by now, so the last one that was there stays on screen. */
export function usePerson(id: string) {
  const now = useApp().accounts.people.find((person) => person.id === id)
  const [first] = useState(now)
  return (now ?? first)!
}

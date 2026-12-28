import type { Changes } from '@/domain/sync.js'
import type { LedgerData } from '@/types'

const lists = ['rows', 'cats', 'bills'] as const
const settings = ['version', 'start', 'opening', 'included', 'reminder', 'enabled', 'rates', 'plans'] as const

/** What a change did, as the server would say it. Records that stayed as they were are the same objects. */
export function changesBetween(before: LedgerData, after: LedgerData): Changes {
  const changes: Changes = { rows: [], cats: [], bills: [], removed: {}, reviewed: {} }
  for (const kind of lists) {
    if (before[kind] === after[kind]) continue
    const old = new Map<string, unknown>(before[kind].map((item) => [item.id, item]))
    const changed = []
    for (const item of after[kind]) {
      if (old.get(item.id) !== item) changed.push(item)
      old.delete(item.id)
    }
    Object.assign(changes, { [kind]: changed })
    if (old.size) changes.removed[kind] = [...old.keys()]
  }
  if (before.reviewed !== after.reviewed) {
    const days = [...Object.keys(before.reviewed), ...Object.keys(after.reviewed)]
    const months = new Set(
      days.filter((day) => !before.reviewed[day] !== !after.reviewed[day]).map((day) => day.slice(0, 7))
    )
    for (const month of months)
      changes.reviewed[month] = Object.keys(after.reviewed)
        .filter((day) => after.reviewed[day] && day.startsWith(month))
        .sort()
  }
  if (settings.some((key) => before[key] !== after[key]))
    changes.settings = Object.fromEntries(settings.map((key) => [key, after[key]])) as Changes['settings']
  return changes
}

/** Whether two values hold the same, whatever the order of their fields. Empty fields do not count. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b || (a == null && b == null)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const [one, other] = [a, b] as Record<string, unknown>[]
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].every((key) => isSame(one[key], other[key]))
}

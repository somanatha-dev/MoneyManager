// Keeps the ledger on this device the same as the one on the server. The server sends either a whole
// ledger or only what changed, in the order the server keeps it.

/** The ledger after what the server sent. `news` has a `ledger`, `changes`, or nothing new. */
export function follow(db, { ledger, changes }) {
  if (ledger) return ledger
  if (!changes) return db
  const { rows, cats, bills, goals = [], hints = [], removed, reviewed, settings } = changes
  const kept = (kind) => {
    const gone = new Set(removed[kind])
    const list = db[kind] || []
    return gone.size ? list.filter((item) => !gone.has(item.id)) : list
  }
  // An entry that changed moves to the end, as it does when it is edited here.
  const newer = new Set(rows.map((row) => row.id))
  const months = new Set(Object.keys(reviewed))
  return {
    ...db,
    ...settings,
    rows: rows.length ? [...kept('rows').filter((row) => !newer.has(row.id)), ...rows] : kept('rows'),
    cats: replaced(kept('cats'), cats),
    bills: replaced(kept('bills'), bills),
    goals: replaced(kept('goals'), goals),
    hints: replaced(kept('hints'), hints),
    reviewed: months.size
      ? Object.fromEntries([
          ...Object.entries(db.reviewed).filter(([day]) => !months.has(day.slice(0, 7))),
          ...Object.values(reviewed).flatMap((days) => days.map((day) => [day, true])),
        ])
      : db.reviewed,
  }
}

/** Everything but entries keeps its place when it changes. */
function replaced(list, changed) {
  if (!changed.length) return list
  const newer = new Map(changed.map((item) => [item.id, item]))
  const known = new Set(list.map((item) => item.id))
  return [...list.map((item) => newer.get(item.id) || item), ...changed.filter((item) => !known.has(item.id))]
}

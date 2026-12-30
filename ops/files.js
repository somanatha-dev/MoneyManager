// The names of the backups, and how long each one is kept.
const pattern = /^moneymanager-(\d{4}-\d{2}-\d{2})T\d{4}(-problem)?\.archive\.gz\.age$/

// 1 January 1970 was a Thursday, and a week begins on Monday.
const week = (day) => Math.floor((Date.parse(day) / 86400000 + 3) / 7)
const month = (day) => day.slice(0, 7)

/**
 * Which backups can go. Everything from the last 7 days that have one stays, and then the last one of each of 4 weeks
 * and 12 months. It counts backups and not the calendar, so a computer that was off for a year deletes nothing at once.
 */
function tooOld(names) {
  const files = names
    .map((name) => pattern.exec(name))
    .filter(Boolean)
    .map(([name, day, problem]) => ({ name, day, problem }))
    .sort((a, b) => (a.name < b.name ? 1 : -1))
  const days = new Set([...new Set(files.map((file) => file.day))].slice(0, 7))
  const kept = new Set(files.filter((file) => days.has(file.day)))
  // One with a problem never takes the place of a good one.
  const good = files.filter((file) => !file.problem)
  for (const [most, period] of [
    [4, week],
    [12, month],
  ]) {
    const last = new Map()
    for (const file of good) if (!last.has(period(file.day))) last.set(period(file.day), file)
    for (const file of [...last.values()].slice(0, most)) kept.add(file)
  }
  return files.filter((file) => !kept.has(file)).map((file) => file.name)
}

module.exports = { pattern, tooOld }

// A report of somebody's money as a file. The server makes it. This is what both apps ask for, and how they say it.
import { withPassword } from './account.js'
import { advance, datePart, label, lastDay } from './model.js'
import { whyOff } from './rules.js'

/** The first day of the financial year that a day is in. In India it begins in April. */
const financialYear = (day) => {
  const year = Number(day.slice(0, 4))
  return (day.slice(5, 7) >= '04' ? year : year - 1) + '-04-01'
}
const twoYears = (from) => `${from.slice(0, 4)}–${String(Number(from.slice(2, 4)) + 1).padStart(2, '0')}`

/** What can be chosen with one tap. "own" is for any other days. */
export function exportPeriods(today) {
  const month = datePart(today)
  const before = advance(month, -1)
  const year = financialYear(today)
  const last = advance(datePart(year), -12) + '-01'
  return [
    { id: 'month', name: 'This month', from: month + '-01', to: today },
    { id: 'before', name: 'Last month', from: before + '-01', to: lastDay(before) },
    { id: 'year', name: 'This year', from: today.slice(0, 4) + '-01-01', to: today },
    { id: 'financial', name: 'Financial year ' + twoYears(year), from: year, to: today },
    { id: 'lastFinancial', name: 'Financial year ' + twoYears(last), from: last, to: lastDay(advance(datePart(last), 11)) },
  ]
}
export const exportDays = ({ from, to }) => {
  const words = (day) => label(day, { day: 'numeric', month: 'short', year: 'numeric' })
  return from === to ? words(from) : words(from) + ' to ' + words(to)
}

/** Why there are none for a while, or nothing. The records themselves can always be saved. */
export const exportsOff = (state) =>
  state?.off ? whyOff('reports', state.off) + ' You can still save all your records under “Backup”.' : ''
/** `state` is what the server says about this week. */
export function exportsLeft({ left, most, next, again }, { from, to }) {
  if (again.some((x) => x.from === from && x.to === to)) return 'You had this report in the last day. It does not count again.'
  if (left) return `${left} of ${most} left this week.`
  return `None left this week. There are new ones from ${label(next, { weekday: 'long', day: 'numeric', month: 'long' })} on.`
}
/** Whether the server would make this one. */
export const canExport = (state, { from, to }) =>
  !state.off && (state.left > 0 || state.again.some((x) => x.from === from && x.to === to))

/** `confirm` asks for the password again when it was typed too long ago. */
export const exportsOf = (account, confirm) => ({
  state: async () => (await account.call('/exports')).data,
  /** Gives back `{ name, type, file }` with the file in base64, and the new state of the week. */
  async make(body) {
    // What was typed a moment ago belongs into the report too.
    await account.sync()
    if (account.get().waiting.length) throw new Error('No connection. Check your internet and try again.')
    const ask = () => account.call('/exports', { method: 'POST', body, seconds: 90 })
    return (await withPassword(ask, confirm)).data
  },
})
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const values = new Uint8Array(128)
for (let i = 0; i < 64; i++) values[digits.charCodeAt(i)] = i
/** The file itself. Written out, because not every phone has a function for it. */
export function bytesOf(base64) {
  const length = base64.replace(/=+$/, '').length
  const bytes = new Uint8Array((length * 3) >> 2)
  let held = 0
  let bits = 0
  let at = 0
  for (let i = 0; i < length; i++) {
    held = ((held << 6) | values[base64.charCodeAt(i)]) & 0xffff
    bits += 6
    if (bits < 8) continue
    bits -= 8
    bytes[at++] = (held >> bits) & 255
  }
  return bytes
}

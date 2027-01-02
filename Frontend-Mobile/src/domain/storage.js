import { validDate } from './bills.js'
/** Savings goals and remembered categories came later, so older ledgers and backups have none. */
export const migrateLedger = (value) => ({
  ...value,
  bills: value.bills ?? [],
  goals: value.goals ?? [],
  hints: value.hints ?? [],
  version: 2,
})
function validBills(value) {
  const keys = new Set()
  return (
    (value.version == null || value.version <= 2) &&
    (value.bills === undefined ||
      (Array.isArray(value.bills) &&
        value.bills.every(
          (b) =>
            b &&
            typeof b.id === 'string' &&
            typeof b.name === 'string' &&
            ['active', 'paused', 'ended'].includes(b.status) &&
            typeof b.group === 'string' &&
            b.changes &&
            typeof b.changes === 'object' &&
            Object.keys(b.changes).every(
              (day) => validDate(day) && b.changes[day] && (!b.changes[day].due || validDate(b.changes[day].due))
            ) &&
            (b.interval === null || (Number.isSafeInteger(b.interval) && b.interval >= 0 && validDate(b.start)))
        ))) &&
    value.rows.every((r) => {
      if (!r.bill) return true
      if (
        !r.bill.key ||
        keys.has(r.bill.key) ||
        r.type !== 'expense' ||
        !r.fixed ||
        !value.bills?.some((b) => b.id === r.bill.series)
      )
        return false
      keys.add(r.bill.key)
      return true
    })
  )
}
const isGoal = (goal) =>
  goal &&
  typeof goal.id === 'string' &&
  typeof goal.name === 'string' &&
  [goal.target, goal.monthly].every((amount) => Number.isSafeInteger(amount) && amount > 0) &&
  Number.isSafeInteger(goal.saved) &&
  goal.saved >= 0 &&
  (!goal.last || /^\d{4}-\d{2}$/.test(goal.last))
const isHint = (hint) => hint && ['id', 'words', 'cat'].every((key) => typeof hint[key] === 'string')
const optional = (list, isItem) => list === undefined || (Array.isArray(list) && list.every(isItem))

const prefix = 'moneymanager:salary:1:'

export function readLocal(name, fallback, isValid = () => true) {
  try {
    const raw = localStorage.getItem(prefix + name)
    if (raw === null) return { value: fallback, error: '' }
    const value = JSON.parse(raw)
    if (isValid(value)) return { value, error: '' }
  } catch {
    return { value: fallback, error: 'Saved data could not be read. The original copy is protected.' }
  }
  return { value: fallback, error: 'Saved data could not be read. The original copy is protected.' }
}

export function writeLocal(name, value) {
  localStorage.setItem(prefix + name, JSON.stringify(value))
}

export function isLedger(value) {
  return (
    !!value &&
    validDate(value.start) &&
    Number.isSafeInteger(value.opening) &&
    ['rows', 'cats', 'rates', 'plans'].every((key) => Array.isArray(value[key])) &&
    value.reviewed &&
    typeof value.reviewed === 'object' &&
    /^\d{2}:\d{2}$/.test(value.reminder) &&
    value.rows.every(
      (row) =>
        row &&
        typeof row.id === 'string' &&
        validDate(row.date) &&
        /^\d{2}:\d{2}$/.test(row.time) &&
        Number.isSafeInteger(row.amount) &&
        row.amount > 0 &&
        ['expense', 'income', 'salary', 'invest', 'borrow', 'repay'].includes(row.type)
    ) &&
    validBills(value) &&
    optional(value.goals, isGoal) &&
    optional(value.hints, isHint) &&
    value.cats.every((cat) => cat && typeof cat.id === 'string' && typeof cat.name === 'string') &&
    [...value.rates, ...value.plans].every((plan) => plan && /^\d{4}-\d{2}$/.test(plan.since))
  )
}

export function isPreferences(value) {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (!value.version || value.version <= 2) &&
    ['dayFirst', 'showDay', 'showInsights', 'hidden'].every(
      (k) => !(k in value) || typeof value[k] === 'boolean'
    ) &&
    (!value.theme || ['dark', 'light', 'phone'].includes(value.theme)) &&
    (!value.chart || ['Pace', 'Priority', 'Money flow'].includes(value.chart))
  )
}

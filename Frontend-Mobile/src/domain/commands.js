// Every change to a ledger as a request to the server: path, details and method. The apps also make the change
// themselves with the same rules, so it can be seen before the server answers.

/** New records get their id here, so they can be changed again right away and are never saved twice. */
export function entryCommand(row, { edit = false, category, allowDuplicate = false } = {}) {
  const { id, type, amount, note, date, time, cat, fixed, level, loan, due } = row
  const fields = { type, amount, note, date, time, cat, fixed, level, loan, due, allowDuplicate }
  if (category) fields.newCategory = categoryFields(category)
  return edit ? ['/entries/' + id, fields, 'patch'] : ['/entries', { id, ...fields }]
}
export const deleteEntryCommand = (id) => ['/entries/' + id, null, 'delete']

function categoryFields(c) {
  const { id, name, icon, tint, level, fixed, archived } = c
  return { id, name, icon, tint, level, fixed, archived }
}
export const addCategoryCommand = (category) => ['/categories', categoryFields(category)]
export const editCategoryCommand = (id, change) => ['/categories/' + id, change, 'patch']

function billFields(b) {
  const { id, name, template, start, interval, variable, amount, level, lead, cat, anchor, end, notes } = b
  return { id, name, template, start, interval, variable, amount, level, lead, cat, anchor, end, notes }
}
export const addBillCommand = (b) => ['/bills', billFields(b)]
/** `next` is the bill that takes over from `b`, on `cutoff` when only later dates change. */
export const reviseBillCommand = (b, next, cutoff) => {
  const { id, ...details } = billFields(next)
  return ['/bills/' + b.id + '/revisions', { id, details, cutoff }]
}
export const billCommand = (b, action, fields = {}) => ['/bills/' + b.id + '/' + action, fields]
export const occurrenceCommand = (item, fields) => [
  '/bills/' + item.b.id + '/occurrences/' + item.original,
  fields,
  'patch',
]

/** Several entries or bills from one sentence. All of them are saved, or none. */
export const addEntriesCommand = (entries) => ['/entries/batch', { entries }]
export const addBillsCommand = (bills) => ['/bills/batch', { bills }]

const goalFields = ({ id, name, target, monthly, saved }) => ({ id, name, target, monthly, saved })
export const addGoalCommand = (goal) => ['/goals', goalFields(goal)]
export const editGoalCommand = (id, change) => ['/goals/' + id, change, 'patch']
export const deleteGoalCommand = (id) => ['/goals/' + id, null, 'delete']

/** Which category a description belongs to, because the person asked to remember it. */
export const rememberCommand = ({ id, words, cat }) => ['/hints', { id, words, cat }]
export const forgetCommand = (id) => ['/hints/' + id, null, 'delete']

export const reviewCommand = (date) => ['/reviews/' + date, {}, 'put']
export const reminderCommand = ({ reminder, enabled }) => ['/settings/reminder', { reminder, enabled }, 'put']
export const planCommand = (fields) => ['/plan', planFields(fields), 'patch']
/** The first ledger of an account. */
export const startCommand = ({ rates, plans, ...opening }) => [
  '/ledger',
  planFields({ opening, rate: rates[0], plan: plans[0] }),
]
function planFields({ opening, rate, plan }) {
  const fields = { rate, plan }
  if (opening) {
    const { start, opening: cash, included } = opening
    fields.opening = { start, opening: cash, included: included || null }
  }
  return fields
}

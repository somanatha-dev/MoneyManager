import { spentByCategory } from '@/domain/insights.js'
import { datePart, expenses, label, sum } from '@/domain/model.js'
import type { Tokens } from '@/theme/palette'
import type { Category, EntryType, LedgerData, Row, Summary } from '@/types'

// Plain sentences for the figures in a report, the same as on the website. Nothing here changes a figure.
type Money = (paise: number) => string
type Dates = { from: string; to: string }
export type Kind = 'Week' | 'Month' | 'Year' | 'Custom'

export const joinNames = (names: string[]) =>
  names.length < 2 ? names[0] || '' : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)

// "Dining" reads "dining" inside a sentence. Names such as "EMI" keep their capitals.
const inSentence = (name: string) => (/^[A-Z][^A-Z]*$/.test(name) ? name[0].toLowerCase() + name.slice(1) : name)
const joinCategories = ([first, ...others]: string[]) => joinNames([first, ...others.map(inSentence)])

export function periodName({ from, to }: Dates, kind: Kind, today: string) {
  const year = to.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + to.slice(0, 4)
  if (kind === 'Year') return to.slice(0, 4)
  if (from === to) return label(from, { weekday: 'short', day: 'numeric', month: 'long' }) + year
  if (datePart(from) === datePart(to))
    return `${Number(from.slice(-2))} to ${label(to, { day: 'numeric', month: 'long' })}${year}`
  const start = from.slice(0, 4) === to.slice(0, 4) ? '' : ' ' + from.slice(0, 4)
  return `${label(from)}${start} to ${label(to)}${year || (start && ' ' + to.slice(0, 4))}`
}

export function spendingStory(db: LedgerData, data: Summary, fmt: Money) {
  const rows: Row[] = expenses(data.rows).filter((row: Row) => !row.fixed)
  const total: number = sum(rows)
  if (!total)
    return {
      title: 'Nothing spent day to day',
      text: data.fixed ? `Bills took ${fmt(data.fixed)}.` : 'Nothing is recorded for these days.',
    }
  const groups = spentByCategory(db, rows)
  const top = groups.slice(0, 2)
  return {
    title: `${joinCategories(top.map((cat) => cat.name))} took ${fmt(sum(top))}`,
    text:
      groups.length <= 2
        ? 'That is everything you spent day to day.'
        : sum(top) > total / 2
          ? `That is most of the ${fmt(total)} you spent day to day.`
          : `You spent ${fmt(total)} day to day.`,
  }
}

const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export function avoidableStory(rows: Row[], leak: { cat: Category; amount: number; total: number }) {
  const share = Math.round(sum(rows) / leak.total)
  const part =
    share <= 1 ? 'Almost all of your spending' : words[share] ? `One rupee in ${words[share]}` : 'A small part'
  return leak.amount > leak.total / 2 ? `${part}, and most of it was ${inSentence(leak.cat.name)}.` : `${part}.`
}

export type FlowPart = { key: string; name: string; value: number; type?: EntryType; color: string }

/** What came in and what happened to it. Both sides always add up to the same total. */
export function flowParts(data: Summary, { flow, danger, ink }: Tokens) {
  const some = (parts: FlowPart[]) => parts.filter((part) => part.value > 0)
  return {
    incoming: some([
      { key: 'opening', name: 'You started with', value: data.opening, color: ink },
      { key: 'salary', name: 'Salary', value: data.salary, type: 'salary', color: ink },
      { key: 'income', name: 'Other income', value: data.income, type: 'income', color: ink },
      { key: 'borrow', name: 'Borrowed', value: data.borrow, type: 'borrow', color: ink },
      { key: 'short', name: 'Short by', value: -data.cash, color: ink },
    ]),
    outgoing: some([
      { key: 'owed', name: 'Short at the start', value: -data.opening, color: danger },
      { key: 'expense', name: 'Spent', value: data.expense, type: 'expense', color: flow.spent },
      { key: 'invest', name: 'Invested', value: data.invest, type: 'invest', color: flow.invested },
      { key: 'repay', name: 'Paid back', value: data.repay, type: 'repay', color: flow.repaid },
      { key: 'left', name: 'Still yours', value: data.cash, color: flow.left },
    ]),
  }
}

export function incomeStory(data: Summary, fmt: Money) {
  const total = Math.max(0, data.opening) + data.salary + data.income + data.borrow
  const sources = [
    data.salary > 0 && 'your salary',
    data.opening > 0 && fmt(data.opening) + ' you started with',
    data.income > 0 && fmt(data.income) + ' of other income',
    data.borrow > 0 && fmt(data.borrow) + ' borrowed',
  ].filter((source): source is string => !!source)
  if (!total) return 'No money came in during these days.'
  return `Out of ${fmt(total)}: ${joinNames(sources)}.`
}

export const previousName = (kind: Kind, { prevFrom }: { prevFrom: string }) =>
  ({ Week: 'the week before', Month: label(prevFrom, { month: 'long' }), Year: prevFrom.slice(0, 4), Custom: '' })[
    kind
  ] || 'the days before'

export type Change = { cat: Category; now: number; then: number; gap: number }

/** How each category moved between two periods, biggest rise first. */
export function categoryChanges(db: LedgerData, rows: Row[], before: Row[]): Change[] {
  const amounts = (list: Row[]) =>
    new Map<string, number>(spentByCategory(db, expenses(list)).map((cat) => [cat.id, cat.amount]))
  const [now, then] = [amounts(rows), amounts(before)]
  return db.cats
    .map((cat) => ({ cat, now: now.get(cat.id) || 0, then: then.get(cat.id) || 0 }))
    .filter((change) => change.now || change.then)
    .map((change) => ({ ...change, gap: change.now - change.then }))
    .sort((a, b) => b.gap - a.gap)
}

export function changeStory(changes: Change[]) {
  const names = (list: Change[]) => joinCategories(list.slice(0, 2).map((change) => change.cat.name))
  const up = changes.filter((change) => change.gap > 0)
  const down = changes.filter((change) => change.gap < 0).reverse()
  return [up.length && names(up) + ' went up.', down.length && names(down) + ' came down.'].filter(Boolean).join(' ')
}

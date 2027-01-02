// For measuring only. Never merged.
import { allowance } from '@/domain/allowance.js'
import { unpaid } from '@/domain/bills.js'
import { spentByCategory } from '@/domain/insights.js'
import { during, expenses, findMatches, summary, datePart, lastDay, earlier } from '@/domain/model.js'
import { observe } from '@/domain/observe.js'
import { disk } from '@/state/store'

const now = () => performance.now()
let zero = now()
export const begin = (what: string) => {
  zero = now()
  console.log('PERF begin ' + what)
}
export const mark = (what: string) => console.log('PERF ' + what + ' ' + Math.round(now() - zero))
export const drawn = (what: string) => requestAnimationFrame(() => requestAnimationFrame(() => mark('drawn ' + what)))
let last = now()
const beat = () => {
  const t = now()
  if (t - last > 45) console.log('PERF blocked ' + Math.round(t - last - 8) + ' until ' + Math.round(t - zero))
  last = t
  setTimeout(beat, 8)
}
beat()
let done = false
export function bench(db: any, today: string, me: string) {
  if (done || db.rows.length < 500) return
  done = true
  const time = (name: string, work: () => unknown) => {
    const all: number[] = []
    for (let i = 0; i < 5; i++) {
      const t = now()
      work()
      all.push(now() - t)
    }
    console.log('BENCH ' + name + ' ' + all.sort((a, b) => a - b)[2]!.toFixed(1))
  }
  const month = datePart(today)
  const text = JSON.stringify(db)
  time('rows ' + db.rows.length + ' size ' + text.length, () => 0)
  time('stringify', () => JSON.stringify(db))
  time('parse', () => JSON.parse(text))
  time('disk.read account', () => disk.read('account:' + me))
  time('during month', () => during(db.rows, month + '-01', today))
  time('summary', () => summary(db, month + '-01', earlier(today, lastDay(month))))
  time('unpaid', () => unpaid(db, today))
  time('allowance', () => allowance(db, today, false))
  time('findMatches month', () => findMatches(during(db.rows, month + '-01', today), db, {}, false))
  time('findMatches all, a word', () => findMatches(db.rows, db, { q: 'lunch' }, false))
  time('spentByCategory all', () => spentByCategory(db, expenses(db.rows)))
  time('observe', () => observe(db, today))
}

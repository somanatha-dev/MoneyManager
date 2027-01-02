import test from 'node:test'
import assert from 'node:assert/strict'
import { changeEntry, summary, fresh } from '../src/domain/model.js'
import {
  agenda,
  agendaEnd,
  amend,
  monthName,
  recordBill,
  retire,
  rule,
  slot,
  successor,
  unpaid,
} from '../src/domain/bills.js'
import { isLedger, isPreferences, migrateLedger } from '../src/domain/storage.js'
import { demoBills, demoDate as today, sample } from './fixtures/ledger.js'

const fixture = () => migrateLedger({ ...sample(), bills: demoBills() })
const fields = { date: today, time: '16:44', level: 0, amount: 79900 }
const totals = (db) => {
  const d = summary(db, '2026-12-01', today)
  return [d.expense, d.left, d.cash, d.everyday, d.debt, d.dailyLimit].map((x) => x / 100)
}

test('v1 migration round trips both ledgers and preserves reviews and categories', () => {
  for (const db of [sample(), fresh(today)]) {
    const original = structuredClone(db)
    const next = migrateLedger(db)
    assert.deepEqual(next, { ...original, bills: [], goals: [], hints: [], version: 2 })
    assert.deepEqual(next, migrateLedger(next))
    assert.ok(isLedger(next))
    assert.deepEqual(totals(next), totals(original))
    assert.equal(isLedger({ ...next, bills: [{ id: 'bad' }] }), false)
    assert.equal(isLedger({ ...next, version: 3 }), false)
    assert.equal(isLedger({ ...next, goals: [{ id: 'bad' }] }), false)
    assert.equal(isLedger({ ...next, hints: [{ id: 'bad' }] }), false)
  }
})
test('what a browser remembers is only used when it makes sense', () => {
  assert.ok(isPreferences({ theme: 'dark', hidden: true, version: 2 }))
  assert.ok(isPreferences({ theme: 'phone' }))
  assert.ok(isPreferences({}))
  for (const wrong of [null, [], { theme: 'pink' }, { hidden: 'yes' }, { chart: 'Pie' }, { version: 3 }])
    assert.equal(!!isPreferences(wrong), false)
})
test('month anchors recover after short months and leap years', () => {
  for (const day of [29, 30, 31]) {
    for (const [year, last] of [
      [2027, 28],
      [2028, 29],
    ]) {
      let b = { ...rule(), start: year + '-01-' + day }
      assert.equal(slot(b, 1), year + '-02-' + last)
      assert.equal(slot(b, 2), year + '-03-' + day)
    }
  }
  let b = { ...rule(), start: '2026-12-31', interval: 2 }
  assert.deepEqual(
    [1, 2, 3].map((i) => slot(b, i)),
    ['2027-02-28', '2027-04-30', '2027-06-30']
  )
  assert.equal(slot({ ...b, interval: 5 }, 1), '2027-05-31')
  assert.equal(slot({ ...b, interval: 0 }, 1), null)
  assert.equal(slot({ ...b, end: '2027-03-05' }, 2), null)
})
test('unpaid schedules never affect money. Early payment links once, edits and deletion reopen dates', () => {
  const db = fixture(),
    item = unpaid(db, today)[0]
  assert.deepEqual(totals(db), [21000, 4000, 20000, 13000, 1000, 17000])
  const paid = recordBill(db, item, fields, today)
  assert.deepEqual(totals(paid), [21799, 3201, 19201, 13000, 1000, 17000])
  assert.equal(summary(paid, '2026-12-01', today).fixedOver, 79900)
  assert.equal(unpaid(paid, today).find((t) => t.b.id === item.b.id).due, '2027-01-29')
  assert.throws(() => recordBill(paid, item, fields, today))
  assert.throws(() => recordBill(db, item, { ...fields, date: '2026-12-29' }, today))
  assert.ok(isLedger(JSON.parse(JSON.stringify(paid))))
  const row = paid.rows.at(-1)
  assert.equal(paid.reviewed[today], undefined)
  const edit = changeEntry(paid, { ...row, amount: 80100 })
  assert.deepEqual(totals(edit), [21801, 3199, 19199, 13000, 1000, 17000])
  const removed = changeEntry(edit, row, true)
  assert.equal(unpaid(removed, today)[0].key, item.key)
  assert.deepEqual(totals(removed), totals(db))
  assert.equal(
    unpaid(paid, today).some((t) => t.key === item.key),
    false
  )
})
test('variable invoice is informational until paid. Early and late dates use actual month', () => {
  const db = fixture(),
    item = unpaid(db, today)[1]
  const updated = amend(db, item, { amount: 134600 })
  assert.deepEqual(totals(db), totals(updated))
  const paid = recordBill(updated, unpaid(updated, today)[1], { ...fields, amount: 134600 }, today)
  assert.deepEqual(totals(paid), [22346, 2654, 18654, 13000, 1000, 17000])
  assert.equal(summary(paid, '2027-01-01', '2027-01-31').expense, 0)
  const late = recordBill(db, unpaid(db, today)[0], { ...fields, date: '2027-01-03' }, '2027-01-03')
  assert.deepEqual(totals(late), totals(db))
  assert.equal(summary(late, '2027-01-01', '2027-01-31').expense, 79900)
})
test('link preserves the original identity and amount, with no duplicate expense', () => {
  const db = fixture(),
    row = db.rows.find((t) => t.note === 'Ice cream')
  const [a, b] = unpaid(db, today)
  const linked = recordBill(db, a, fields, today, row.id)
  assert.equal(linked.rows.at(-1).id, row.id)
  assert.equal(linked.rows.length, db.rows.length)
  assert.deepEqual(totals(linked), [21000, 4000, 20000, 12850, 1000, 17000])
  assert.throws(() => recordBill(linked, b, fields, today, row.id))
})
test('quarterly reschedule, one-off invoice and skip retain the next anchor', () => {
  const db = fixture(),
    item = unpaid(db, today).find((t) => t.due === '2027-04-14')
  const moved = amend(db, item, { due: '2027-04-30', amount: 90000 })
  const next = unpaid(moved, today).filter((t) => t.b.id === item.b.id)
  assert.equal(item.key, next[1].key)
  assert.deepEqual(
    next.map((t) => t.due),
    ['2027-01-14', '2027-04-30', '2027-07-14']
  )
  assert.equal(next[2].amount, null)
  assert.equal(
    unpaid(amend(moved, next[1], { skip: true }), today).some((t) => t.key === item.key),
    false
  )
})
test('missed monthly slots stay separate on pause, resume and end. No invented paused dates', () => {
  const b = { ...rule(), start: '2026-09-30', name: 'Water', amount: 79900 }
  const db = { ...fixture(), bills: [b] }
  const paused = retire(db, b, today, 'paused')
  assert.equal(unpaid(paused, '2027-04-01').length, 3)
  const resumed = successor(paused, paused.bills[0], today, { start: '2027-04-01' })
  assert.deepEqual(
    unpaid(resumed, today).map((t) => t.due),
    ['2026-09-30', '2026-10-30', '2026-11-30', '2027-04-01', '2027-05-01', '2027-06-01']
  )
  const ended = retire(resumed, resumed.bills[1], today)
  assert.deepEqual(totals(ended), totals(db))
  assert.equal(unpaid(ended, today).length, 3)
})
test('editing a future series preserves early paid history, deletion reopens just one invoice', () => {
  const db = fixture(),
    b = db.bills[0]
  const paid = recordBill(
    db,
    unpaid(db, today).find((t) => t.due === '2027-01-29'),
    fields,
    today
  )
  const edited = successor(paid, b, today, { amount: 85000 }, b.start)
  assert.equal(unpaid(edited, today).filter((t) => t.due === '2027-01-29').length, 0)
  assert.equal(
    unpaid(changeEntry(edited, paid.rows.at(-1), true), today).filter((t) => t.due === '2027-01-29').length,
    1
  )
})
test('irregular refills have no due date, and each real refill gets its own id', () => {
  const b = { ...rule(2), name: 'Gas' }
  const db = { ...fixture(), bills: [b] }
  assert.deepEqual(unpaid(db, '2030-12-31'), [])
  const one = recordBill(db, { b }, fields, today)
  const two = recordBill(one, { b }, fields, today)
  assert.notEqual(two.rows.at(-1).bill.key, two.rows.at(-2).bill.key)
  assert.ok(isLedger(two))
})
test('opening salary protection applies once for that month', () => {
  const db = { ...fresh(today), included: '2026-12' }
  const pay = { ...fields, id: 's', type: 'salary' }
  assert.throws(() => changeEntry(db, pay))
  assert.equal(changeEntry(db, { ...pay, date: '2027-01-01' }).rows.length, 1)
})

test('resuming today keeps the original unpaid slot exactly once', () => {
  const b = { ...rule(1), start: today, amount: 79900 }
  const db = { ...fixture(), bills: [b] }
  const paused = retire(db, b, today, 'paused')
  const resumed = successor(paused, paused.bills[0], today, { start: today })
  const due = unpaid(resumed, today).filter((item) => item.due === today)
  assert.equal(due.length, 1)
  assert.equal(due[0].b.id, b.id)
})

test('bills come month by month, with payday in its place and what each month comes to', () => {
  const bill = (due, amount, estimate = false) => ({ due, amount, estimate })
  const items = [
    bill('2026-12-29', 79900),
    bill('2027-01-05', 120000),
    bill('2027-01-20', null),
    bill('2027-02-01', 5000),
  ]
  const parts = agenda(items, '2027-01-05')
  assert.deepEqual(
    parts.map(({ month, total, about }) => [month, total, about]),
    [
      ['2026-12', 79900, false],
      // One of them has no price yet.
      ['2027-01', 120000, true],
      ['2027-02', 5000, false],
    ]
  )
  // Payday stands in front of the bills of its own day.
  assert.deepEqual(
    parts[1].list.map(({ day, item }) => [day, item?.amount]),
    [
      ['2027-01-05', undefined],
      ['2027-01-05', 120000],
      ['2027-01-20', null],
    ]
  )
  assert.equal(agenda(items, '').flatMap(({ list }) => list).length, 4)
  assert.deepEqual(agenda([], '2027-01-05'), [])
  // Payday after the last bill still has its month.
  assert.equal(agenda(items, '2027-03-01').at(-1).month, '2027-03')
  // Always up to the end of a month, and at least forty days.
  assert.deepEqual(['2026-12-27', '2027-01-01'].map(agendaEnd), ['2027-02-28', '2027-02-28'])
  assert.deepEqual(
    [monthName('2026-12', '2026-12-27'), monthName('2027-01', '2026-12-27')],
    ['December', 'January 2027']
  )
})

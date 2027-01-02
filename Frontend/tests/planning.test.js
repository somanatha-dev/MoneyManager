import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { aboutDevice, deviceIcon, deviceName, endQuestion, endWords } from '../src/domain/devices.js'
import { allowance, dayIsOver, nextPayday, salaryIsDue, untilText } from '../src/domain/allowance.js'
import { billCards, billIcon, payments, templateFor } from '../src/domain/billCards.js'
import { amend, recordBill, retire, rule, unpaid } from '../src/domain/bills.js'
import {
  categoryLook,
  exactCategory,
  guessIcon,
  keepPlaces,
  matchCategories,
  fitsAsName,
  nameFrom,
  newCategory,
  parseQuick,
  rankCategories,
  recentCategories,
  withCategory,
} from '../src/domain/categories.js'
import { bytesOf, canExport, exportPeriods, exportsLeft } from '../src/domain/exports.js'
import { evenPace, fresh, label, money, shift } from '../src/domain/model.js'
import { validEmail } from '../src/domain/people.js'
import { migrateLedger } from '../src/domain/storage.js'
import { demoBills, demoDate, sample as rawSample } from './fixtures/ledger.js'

const sample = () => ({ ...rawSample(), bills: demoBills() })

test('the daily amount keeps bill money aside and shares the rest over the days left', () => {
  const share = allowance(sample(), demoDate)
  assert.equal(share.free, share.budget - share.spent - share.kept)
  assert.equal(share.free, 320100)
  assert.equal(share.left, 5)
  assert.equal(share.daily, 64000)
  // Tomorrow's share leaves today out.
  const evening = allowance(sample(), demoDate, true)
  assert.equal(evening.left, 4)
  assert.equal(evening.daily, 80000)
})

test('a finished day is one marked complete, or any day after nine in the evening', () => {
  const db = sample()
  delete db.reviewed[demoDate]
  assert.equal(dayIsOver(db, demoDate, '20:59'), false)
  assert.equal(dayIsOver(db, demoDate, '21:00'), true)
  db.reviewed[demoDate] = true
  assert.equal(dayIsOver(db, demoDate, '08:00'), true)
})

test('no limit gives no daily amount, and overspending never shows a negative one', () => {
  assert.equal(allowance(fresh('2026-12-01'), demoDate), null)
  const db = sample()
  db.plans = [{ since: '2026-12', budget: 100000, fixed: 0 }]
  const share = allowance(db, demoDate)
  assert.ok(share.free < 0)
  assert.equal(share.daily, 0)
})

test('the last day of a month still counts itself', () => {
  const share = allowance(sample(), '2026-12-31', true)
  assert.equal(share.left, 1)
  assert.equal(share.lastDayOnly, true)
})

test('payday moves to the next month once it has come', () => {
  const db = fresh('2026-12-01')
  assert.equal(nextPayday(db, '2026-12-10'), '')
  db.rates = [{ since: '2026-12', salary: 5000000, payday: 31 }]
  assert.equal(nextPayday(db, '2026-12-10'), '2026-12-31')
  assert.equal(nextPayday(db, '2027-01-31'), '2027-02-28')
})

/** Somebody who starts with these numbers, in whole rupees. */
function starting({ on, cash = 0, salary = 0, payday = 1, limit, included, rows = [], ...more }) {
  const db = migrateLedger(fresh(on))
  db.opening = cash * 100
  const since = on.slice(0, 7)
  if (salary) db.rates = [{ since, salary: salary * 100, payday }]
  if (limit != null) db.plans = [{ since, budget: limit * 100, fixed: 0 }]
  if (included) db.included = since
  db.rows = rows.map(([type, date, rupees, extra], i) => ({
    ...{ id: 'r' + i, type, date, time: '09:00', amount: rupees * 100, note: '' },
    ...(type === 'expense' ? { cat: 'food', level: 0 } : {}),
    ...extra,
  }))
  return { ...db, ...more }
}
/** What the Home page says, in whole rupees. */
function says(db, today, over) {
  const share = allowance(db, today, over)
  return `${share.daily / 100} ${untilText(share)}`
}

test('nobody is told to spend money they do not have', () => {
  // 100 rupees two days before payday, and a limit of 20,000 for a month.
  const person = { on: '2026-12-30', cash: 100, salary: 30000, limit: 20000, included: true }
  assert.equal(says(starting(person), '2026-12-30'), '50 a day until payday')
  assert.equal(says(starting(person), '2026-12-31'), '100 until payday')
  // After nine in the evening the next day is meant.
  assert.equal(says(starting(person), '2026-12-30', true), '100 until payday')
  const spent = { ...person, rows: [['expense', '2026-12-30', 70]] }
  assert.equal(says(starting(spent), '2026-12-31'), '30 until payday')
  const all = { ...person, rows: [['expense', '2026-12-30', 130]] }
  assert.equal(says(starting(all), '2026-12-31'), '0 until payday')
  // The salary came. Now the limit decides again, for a whole month.
  const paid = starting({ ...person, rows: [['salary', '2027-01-01', 30000]] })
  assert.equal(says(paid, '2027-01-01'), '645 a day until payday')
  // Most of it was invested at once. What is left has to last until the next salary.
  const invested = {
    ...person,
    rows: [
      ['salary', '2027-01-01', 30000],
      ['invest', '2027-01-01', 25000],
    ],
  }
  assert.equal(says(starting(invested), '2027-01-01'), '164 a day until payday')
})

test('a month that somebody starts in the middle of only has the limit of its remaining days', () => {
  const rich = { cash: 500000, salary: 30000, limit: 31000, included: true }
  const inDecember = (day) => says(starting({ ...rich, on: '2026-12-' + day }), '2026-12-' + day)
  assert.equal(inDecember('01'), '1000 a day until payday')
  assert.equal(inDecember('16'), '1000 a day until payday')
  assert.equal(inDecember('30'), '1000 a day until payday')
  assert.equal(inDecember('31'), '1000 on the last day')
  const share = allowance(starting({ ...rich, on: '2026-12-30' }), '2026-12-30')
  assert.equal(share.budget, 3100000, 'the limit stays what was typed')
  assert.equal(share.before, 2900000)
  assert.equal(share.free, 200000)
  // A bill that is still to come this month belongs to the limit in full, however late somebody starts.
  const rent = {
    ...rule(0),
    id: 'rent',
    group: 'rent',
    name: 'Rent',
    start: '2026-12-31',
    interval: 1,
    amount: 1550000,
  }
  const withRent = allowance({ ...starting({ ...rich, on: '2026-12-30' }), bills: [rent] }, '2026-12-30')
  assert.equal(withRent.kept, 1550000)
  assert.equal(withRent.free, 100000, 'two days of what is left of the limit after the rent')
  // The month after counts in full.
  assert.equal(allowance(starting({ ...rich, on: '2026-12-30' }), '2027-01-10').before, 0)
  const db = starting({ ...rich, on: '2026-12-30' })
  assert.equal(evenPace(db, '2026-12', 30, 3100000), 100000)
  assert.equal(evenPace(db, '2026-12', 31, 3100000), 200000)
  assert.equal(evenPace(db, '2027-01', 31, 3100000), 3100000)
})

test('bills, loans and savings before payday are not there to be spent', () => {
  const person = { on: '2026-12-01', cash: 10000, salary: 30000, payday: 11, limit: 100000 }
  assert.equal(says(starting(person), '2026-12-01'), '1000 a day until payday')
  const bill = (start) => ({ ...rule(0), id: 'b', group: 'b', name: 'Wi-Fi', start, interval: 1, amount: 200000 })
  assert.equal(says(starting({ ...person, bills: [bill('2026-12-10')] }), '2026-12-01'), '800 a day until payday')
  assert.equal(says(starting({ ...person, bills: [bill('2026-12-11')] }), '2026-12-01'), '1000 a day until payday')
  const loan = [['borrow', '2026-12-01', 5000, { id: 'loan', note: 'Aarav', due: '2026-12-08' }]]
  assert.equal(says(starting({ ...person, rows: loan }), '2026-12-01'), '1000 a day until payday')
  const goals = [{ id: 'g', name: 'Laptop', target: 5000000, monthly: 100000, saved: 400000 }]
  assert.equal(says(starting({ ...person, goals }), '2026-12-01'), '600 a day until payday')
  assert.equal(
    says(starting({ ...person, goals: [{ ...goals[0], done: true }] }), '2026-12-01'),
    '1000 a day until payday'
  )
})

test('on payday and shortly after, a salary that is not recorded can still come', () => {
  const person = { on: '2026-12-20', cash: 100, salary: 30000, limit: 20000, included: true }
  assert.equal(says(starting(person), '2027-01-01'), '100 until your salary comes')
  assert.equal(says(starting(person), '2027-01-07'), '100 until your salary comes')
  // After a week nobody waits any longer, and the money has to last until the next one.
  assert.equal(says(starting(person), '2027-01-08'), '4 a day until payday')
  const db = starting(person)
  assert.equal(salaryIsDue(db, '2026-12', '2026-12-30'), false, 'it is part of the money they started with')
  assert.equal(salaryIsDue(db, '2027-01', '2026-12-31'), false)
  assert.equal(salaryIsDue(db, '2027-01', '2027-01-01'), true)
  assert.equal(salaryIsDue(db, '2027-01', '2027-01-30'), true, 'it is still asked for')
  // From before they started, and nobody said that it is part of the money.
  const old = starting({ ...person, on: '2026-12-30', included: false })
  assert.equal(salaryIsDue(old, '2026-12', '2026-12-30'), false)
  const justBefore = starting({ ...person, on: '2026-12-03', included: false })
  assert.equal(salaryIsDue(justBefore, '2026-12', '2026-12-03'), true, 'two days late, so it may still come')
  assert.equal(salaryIsDue(justBefore, '2026-12', '2026-12-08'), false)
})

test('without a word about the money there is, only the limit counts', () => {
  const person = { on: '2026-12-01', limit: 31000 }
  assert.equal(says(starting(person), '2026-12-01'), '1000 a day until 31 Dec')
  const spending = { ...person, rows: [['expense', '2026-12-01', 1000]] }
  assert.equal(says(starting(spending), '2026-12-02'), '1000 a day until 31 Dec')
  // An income tells it. Without a salary the money has to last until the end of the month.
  const earning = { ...person, rows: [['income', '2026-12-01', 3100]] }
  assert.equal(says(starting(earning), '2026-12-01'), '100 a day until 31 Dec')
})

test('whatever the day and the money, the daily amount never adds up to more than there is', () => {
  let seed = 7
  const pick = (from, to) => {
    seed = (seed * 48271) % 2147483647
    return from + (seed % (to - from + 1))
  }
  for (let i = 0; i < 3000; i++) {
    const on = shift('2026-01-01', pick(0, 900))
    const today = shift(on, pick(0, 70))
    const cash = pick(0, 1) ? pick(1, 500) : pick(1, 200000)
    const rows = Array.from({ length: pick(0, 6) }, () => ['expense', shift(on, pick(0, 20)), pick(1, 3000)])
    const db = starting({
      ...{ on, cash, salary: pick(0, 60000), payday: pick(1, 31), limit: pick(1, 60000) },
      included: !!pick(0, 1),
      rows: rows.filter(([, date]) => date <= today),
    })
    const over = !!pick(0, 1)
    const share = allowance(db, today, over)
    const about = JSON.stringify({ on, today, over, cash, share: { ...share, bills: undefined } })
    assert.ok(share.daily >= 0 && Number.isInteger(share.daily / 100), about)
    assert.ok(share.daily * share.left <= Math.max(0, share.free), about)
    if (share.money) assert.ok(share.daily * share.money.left <= share.money.free, about)
    assert.ok(share.before >= 0 && share.before <= share.budget, about)
    assert.ok(share.left >= 1 && share.left <= 31, about)
    assert.match(untilText(share), /^(?:a day until|until|on the last day)/, about)
  }
})

test('categories are ordered by how many entries they have, then by the newest', () => {
  const row = (id, cat, date) => ({ id, cat, date, time: '10:00', type: 'expense', amount: 100 })
  const db = {
    ...fresh('2026-12-01'),
    rows: [
      row('1', 'food', '2026-12-01'),
      row('2', 'car', '2026-12-02'),
      row('3', 'car', '2026-12-03'),
      row('4', 'veg', '2026-12-04'),
      { ...row('5', 'fruit', '2026-12-05'), type: 'invest' },
    ],
  }
  assert.deepEqual(
    rankCategories(db)
      .slice(0, 3)
      .map((cat) => [cat.id, cat.count]),
    [
      ['car', 2],
      ['veg', 1],
      ['food', 1],
    ]
  )
  db.cats = db.cats.map((cat) => (cat.id === 'car' ? { ...cat, archived: true } : cat))
  assert.ok(!rankCategories(db).some((cat) => cat.id === 'car'))
})

test('the form offers the ten categories that were used last, and a new one at once', () => {
  const row = (cat, more) => ({
    id: cat,
    cat,
    date: '2026-12-05',
    time: '10:00',
    type: 'expense',
    amount: 100,
    ...more,
  })
  const own = (...names) => names.map((name) => ({ id: name, name, level: 1 }))
  const start = fresh('2026-12-01')
  const ids = (change) => recentCategories({ ...start, ...change }).map(({ id }) => id)
  const first = start.cats.map(({ id }) => id)
  // Nothing was used yet, so the ones from the start are there.
  assert.deepEqual(ids({}), first.slice(0, 10))
  // What was saved last comes first, whatever day it is for, and each of them once.
  const rows = [row('food'), row('car'), row('veg', { date: '2026-11-02' }), row('car')]
  assert.deepEqual(ids({ rows }).slice(0, 3), ['car', 'veg', 'food'])
  // Nobody chose anything for these.
  const quiet = [...rows, row('fruit', { bill: { id: 'b' } }), row('fruit', { type: 'invest' })]
  assert.deepEqual(ids({ rows: quiet }).slice(0, 3), ['car', 'veg', 'food'])
  const archived = start.cats.map((cat) => (cat.id === 'car' ? { ...cat, archived: true } : cat))
  assert.ok(!ids({ rows, cats: archived }).includes('car'))

  // There are never more than ten, and one that was just made is always among them.
  const many = own(...'abcdefghijkl')
  const used = { cats: many, rows: many.map(({ id }) => row(id)) }
  assert.equal(ids(used).join(''), 'lkjihgfedc')
  assert.equal(ids({ ...used, cats: [...many, ...own('new')] }).join(' '), 'l k j i h g f e d new')
})

test('no category moves while the form is open', () => {
  const list = (text) => text.split(' ')
  // Used again: the order only changes the next time.
  assert.deepEqual(keepPlaces(list('a b c'), list('c a b')), list('a b c'))
  // A new one takes the place of the one that it pushed out.
  assert.deepEqual(keepPlaces(list('a b c'), list('n a b')), list('a b n'))
  assert.deepEqual(keepPlaces(list('a b'), list('n a b')), list('a b n'))
  assert.deepEqual(keepPlaces(list('a b c'), list('a c')), list('a c'))
})

test('typed words find a category that exists, or make one with a fitting icon', () => {
  const db = sample()
  assert.deepEqual(
    matchCategories(db, 'auto').map((cat) => cat.id),
    ['car']
  )
  assert.equal(matchCategories(db, 'din')[0].id, 'food')
  assert.deepEqual(matchCategories(db, 'toys'), [])
  assert.equal(exactCategory(db, '  dining ').id, 'food')
  for (const [word, icon] of [
    ['Toys', 'toy'],
    ['gym', 'gym'],
    ['Petrol', 'fuel'],
    ['Pets', 'paw'],
    ['Taxi', 'car'],
    ['Medicines', 'med'],
    ['Auto', 'car'],
    ['Zzz', 'tag'],
  ])
    assert.equal(guessIcon(word), icon, word)
  const toys = newCategory(db, 'new', '  toys   for   kids ')
  assert.equal(toys.name, 'Toys for kids')
  assert.equal(toys.icon, 'toy')
  const next = withCategory(db, toys)
  assert.equal(next.cats.length, db.cats.length + 1)
  assert.equal(withCategory(next, toys), next)
  assert.equal(categoryLook(next.cats.at(-1)).icon, 'toy')
  // Ledgers saved before icons existed still get a look for each category.
  assert.ok(categoryLook({ id: 'old', name: 'Books' }).icon && categoryLook({ id: 'old', name: 'Books' }).tint)
})

test('one line of text splits into an amount and what it was', () => {
  assert.deepEqual(parseQuick('450 toys'), { amount: '450', words: 'toys' })
  assert.deepEqual(parseQuick('toys ₹1,450.50'), { amount: '1450.50', words: 'toys' })
  assert.deepEqual(parseQuick('toys'), { amount: '', words: 'toys' })
  assert.deepEqual(parseQuick('450'), { amount: '450', words: '' })
  // A new category is called after the thing, not after the sentence about it.
  assert.equal(nameFrom('I bought a top for rs'), 'top')
  assert.equal(nameFrom('cricket bat'), 'cricket bat')
  assert.equal(nameFrom('for'), 'for')
  assert.ok(fitsAsName(nameFrom('I bought a new cricket bat')))
  assert.ok(!fitsAsName(nameFrom('I bought a top for my sister from the new shop')))
})

test('there is one card for each bill, and its key changes when its next date does', () => {
  const db = sample()
  const cards = (ledger) => billCards(ledger, unpaid(ledger, demoDate))
  const first = cards(db)
  assert.equal(first.length, new Set(db.bills.map((b) => b.group)).size)
  assert.equal(first[0].b.name, 'Home Wi-Fi')

  const skipped = cards(amend(db, first[0].item, { skip: true })).find((card) => card.group === first[0].group)
  assert.notEqual(skipped.key, first[0].key)
  assert.equal(skipped.item.due, '2027-01-29')

  const paid = recordBill(
    db,
    first[0].item,
    { amount: 79900, date: demoDate, time: '10:00', cat: null, level: 0 },
    demoDate
  )
  assert.equal(payments(paid, first[0].group).length, 1)

  const paused = cards(retire(db, first[0].b, demoDate, 'paused'))
  assert.equal(paused.length, first.length)
  assert.equal(paused.find((card) => card.group === first[0].group).paused, true)
  assert.equal(cards(retire(db, first[0].b, demoDate, 'ended')).length, first.length - 1)
})

test('a bill name picks its template and icon', () => {
  assert.equal(templateFor('Airtel broadband'), 1)
  assert.equal(templateFor('BESCOM power'), 0)
  assert.equal(templateFor('Gym'), 7)
  assert.equal(billIcon({ ...rule(), name: 'Gym' }), 'gym')
  assert.equal(billIcon({ ...rule(), name: 'Something' }), 'calendar')
})

test('an account needs a whole email address', () => {
  assert.ok(validEmail(' a@b.co '))
  assert.ok(!validEmail('a@b') && !validEmail('name'))
})

// They are written out by hand, because asking the system for each one made pages slow.
test('dates and amounts look the way the system writes them', () => {
  const styles = [
    { day: 'numeric', month: 'short' },
    { month: 'long' },
    { month: 'long', year: 'numeric' },
    { weekday: 'long' },
    { weekday: 'short', day: 'numeric', month: 'short' },
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  ]
  const dates = ['2024-02-29', '2025-01-01', '2026-05-09', '2026-09-30', '2026-12-27']
  for (const date of dates)
    for (const style of styles) {
      const written = new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { ...style, timeZone: 'UTC' })
      assert.equal(label(date, style), written)
    }
  assert.equal(label('2026-12-27'), '27 Dec')
  assert.equal(label('2026-09', { month: 'short' }), 'Sept')
  for (const paise of [0, 5, 50, 100, 99999, 100000, 12345678, 1000000000]) {
    const minimumFractionDigits = paise % 100 ? 2 : 0
    const written = '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits, maximumFractionDigits: 2 })
    assert.equal(money(paise), written)
    if (paise) assert.equal(money(-paise), '−' + written)
  }
})

test('a device is described without sounding more exact than it is', () => {
  const today = '2026-12-27'
  const phone = { name: 'Google Pixel 8', channel: 'native', app: '2.0.0 (12)', seen: today + 'T20:50', current: false }
  assert.equal(aboutDevice(phone, today), 'Version 2.0.0, last used today around 9 pm')
  assert.equal(aboutDevice({ ...phone, seen: today + 'T23:58' }, today), 'Version 2.0.0, last used today around 11 pm')
  assert.equal(aboutDevice({ ...phone, seen: '2026-12-12T09:00' }, today), 'Version 2.0.0, last used 12 Dec')
  assert.equal(aboutDevice({ ...phone, app: undefined, current: true }, today), 'Version 1, this phone, in use now')
  const web = { name: 'Chrome on Windows', channel: 'web', seen: today + 'T09:10', current: true }
  assert.equal(aboutDevice(web, today), 'This browser, in use now')
  assert.equal(aboutDevice({ ...web, current: false }, today), 'Last used today around 9 am')
  const known = { ...web, current: false, knownUntil: '2027-01-26' }
  assert.equal(aboutDevice(known, today), 'Signed out. Needs no code until 26 Jan')
  assert.equal(endWords(known)[0] + ', ' + endWords(web)[0], 'Forget, Sign out')
  assert.match(endQuestion(known), /^Forget Chrome on Windows\? It needs a code/)
  assert.deepEqual([deviceName(web), deviceName({ ...web, name: '' })], ['Chrome on Windows', 'A browser'])
  assert.equal(deviceName({ ...phone, name: '' }), 'A phone')
  assert.deepEqual([web, phone, { ...web, name: 'Chrome on Android' }].map(deviceIcon), ['laptop', 'phone', 'phone'])
})

test('the times to export, and what is left of the week', () => {
  const named = (today) =>
    Object.fromEntries(exportPeriods(today).map(({ id, name, from, to }) => [id, [name, from, to]]))
  assert.deepEqual(named('2026-12-31'), {
    month: ['This month', '2026-12-01', '2026-12-31'],
    before: ['Last month', '2026-11-01', '2026-11-30'],
    year: ['This year', '2026-01-01', '2026-12-31'],
    financial: ['Financial year 2026–27', '2026-04-01', '2026-12-31'],
    lastFinancial: ['Financial year 2025–26', '2025-04-01', '2026-03-31'],
  })
  // Until March the financial year is the one that began last April.
  assert.deepEqual(named('2027-03-31').financial, ['Financial year 2026–27', '2026-04-01', '2027-03-31'])
  assert.deepEqual(named('2027-04-01').financial, ['Financial year 2027–28', '2027-04-01', '2027-04-01'])
  assert.deepEqual(named('2027-01-05').before, ['Last month', '2026-12-01', '2026-12-31'])
  const days = { from: '2026-11-01', to: '2026-11-30' }
  const state = { left: 0, most: 2, next: '2027-01-04', again: [] }
  assert.equal(exportsLeft({ ...state, left: 1 }, days), '1 of 2 left this week.')
  assert.match(exportsLeft(state, days), /^None left this week\. There are new ones from Monday,? 4 January on\.$/)
  assert.equal(canExport(state, days), false)
  assert.equal(canExport({ ...state, again: [days] }, days), true)
  for (const size of [0, 1, 2, 3, 1000]) {
    const bytes = Uint8Array.from({ length: size }, (_, i) => (i * 37) % 256)
    assert.deepEqual(bytesOf(Buffer.from(bytes).toString('base64')), bytes)
  }
})

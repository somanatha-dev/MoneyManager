import test from 'node:test'
import assert from 'node:assert/strict'
import { demoDate, sample, periods, summary, sum } from '../src/domain/model.js'
import { everydaySeries, plannedBy, spendingGroups } from '../src/domain/chartData.js'

test('weekly points reconcile with the ledger, including unreviewed dates', () => {
  const db = sample()
  const period = periods('Week', demoDate, [], demoDate)
  const points = spendingGroups(period, 'Week', db.rows, db.reviewed)
  assert.equal(points.length, 7)
  assert.equal(sum(points), 430000)
  assert.equal(points[1].checked, false)
  assert.deepEqual(
    points.slice(-3).map((p) => p.amount),
    [134000, 67000, 100000]
  )
  assert.equal(points[6].rows.length, 4)
  assert.equal(points[6].checked, true)
})

test('everyday spending excludes rent, uses integer paise and stops on the current day', () => {
  const data = summary(sample(), '2026-12-01', demoDate)
  const points = everydaySeries(data.rows, 27)
  assert.equal(points.length, 28)
  assert.equal(points[0], 0)
  assert.equal(points[27] - points[26], 100000)
  assert.equal(points[27], 1300000)
  assert.equal(points[27] + data.fixed, 2100000)
  assert.equal(plannedBy(data.dailyLimit, demoDate), 1480645)
  assert.equal(plannedBy(null, demoDate), null)
  assert.equal(plannedBy(0, demoDate), 0)
  assert.equal(plannedBy(999, '2024-02-29'), 999)
})

test('a reviewed zero is distinct from an unreviewed zero and a future date', () => {
  const today = '2026-12-22'
  const period = periods('Week', today, [], today)
  const points = spendingGroups(period, 'Week', [], { '2026-12-21': true })
  assert.equal(points[0].amount, 0)
  assert.equal(points[0].checked, true)
  assert.equal(points[1].amount, 0)
  assert.equal(points[1].checked, false)
  assert.ok(points.slice(2).every((t) => t.amount === null && t.future))
})

test('period buckets cover each expense exactly once, including the short final interval', () => {
  const db = sample()
  for (const kind of ['Month', 'Year', 'Custom', 'Day']) {
    const period = periods(kind, demoDate, ['2026-12-03', '2026-12-26'], demoDate)
    const data = summary(db, period.from, period.to)
    const points = spendingGroups(period, kind, data.rows, db.reviewed)
    assert.equal(points.at(-1).b, period.to)
    assert.equal(sum(points), data.expense)
    assert.deepEqual(
      points.flatMap((x) => x.rows.map((r) => r.id)).sort(),
      data.rows
        .filter((r) => r.type === 'expense')
        .map((r) => r.id)
        .sort()
    )
  }
})

test('annual groups respect calendar months, leap days and the current cutoff', () => {
  const today = '2024-03-02'
  const period = periods('Year', today, [], today)
  assert.deepEqual(
    spendingGroups(period, 'Year', [], {}).map((t) => [t.a, t.b]),
    [
      ['2024-01-01', '2024-01-31'],
      ['2024-02-01', '2024-02-29'],
      ['2024-03-01', '2024-03-02'],
    ]
  )
})

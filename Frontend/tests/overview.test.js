import test from 'node:test'
import assert from 'node:assert/strict'
import { fewest, isAsked, parts, partsText } from '../src/domain/counted.js'
import { weekStart } from '../src/domain/model.js'
import * as overview from '../src/domain/overview.js'
import { privacy } from '../src/domain/privacy.js'

const today = '2027-01-02' // a Saturday
const empty = { today: 0, week: 0, month: 0, all: 2, yes: 0 }
const day = (date, more) => ({ day: date, active: 1, broke: 0, failed: 0, refused: 0, braked: 0, ...more })
const look = (...items) => ({ look: items })

test('the title says the one thing to know', () => {
  const { lookRows, overviewTitle } = overview
  const mira = { id: 'review', person: 'p1', name: 'Mira Nair' }
  assert.equal(overviewTitle(null), '')
  assert.equal(overviewTitle(look()), 'Everything works')
  assert.equal(overviewTitle(look({ id: 'reports', count: 1 })), '1 new error report')
  assert.equal(overviewTitle(look(mira)), 'Mira asks for a review')
  assert.equal(overviewTitle(look(mira, { id: 'email' })), '2 things need a look')
  // A later server may find something that this app has no words for.
  assert.equal(overviewTitle(look({ id: 'not-known-yet' })), 'Everything works')
  // Each leads somewhere: to a page, or to the person.
  const all = ['email', 'space', 'ai'].map((id) => ({ id }))
  const counted = ['reports', 'refused'].map((id) => ({ id, count: 60 }))
  for (const row of lookRows(look(mira, ...all, ...counted)))
    assert.ok(row.person || ['Health', 'Controls'].includes(row.page), row.id)
})

test('the chart has a place for every day, and a day that nobody counted is not a zero', () => {
  const { points, axis } = overview.peopleChart(
    { days: [day(today), day('2027-01-01', { active: 0 })], weeks: [] },
    today,
    false
  )
  assert.equal(points.length, 28)
  assert.deepEqual(points.at(-1), { key: today, name: 'Today', amount: 1 })
  assert.deepEqual(points.at(-2), { key: '2027-01-01', name: 'Friday 1 January', amount: 0 })
  assert.deepEqual(points[0], { key: '2026-12-06', name: 'Sunday 6 December', amount: null, none: 'not counted yet' })
  assert.deepEqual(axis, [
    [0, '6 Dec'],
    [13, '19 Dec'],
    [27, 'Today'],
  ])
})

test('half a year has one bar for each week, from Monday on', () => {
  const weeks = [{ from: '2026-12-28', active: 3 }]
  const { points, axis } = overview.peopleChart({ days: [], weeks }, today, true)
  assert.equal(points.length, 26)
  assert.deepEqual(points.at(-1), { key: '2026-12-28', name: 'This week', amount: 3 })
  assert.equal(points.at(-2).name, 'Week from 21 Dec')
  assert.ok(points.every(({ key }) => weekStart(key) === key))
  assert.deepEqual(
    axis.map(([, text]) => text),
    ['Jul', 'Sept', 'Now']
  )
})

test('what they use says nothing that would tell on one of them', () => {
  const { partRows, partsNote } = overview
  const used = { ...Object.fromEntries(parts.map(({ id }) => [id, 0])), entries: 9, bills: null }
  const rows = partRows({ parts: used, people: { ...empty, yes: 10 } })
  assert.deepEqual(
    rows.slice(0, 3).map(({ id, text }) => [id, text]),
    [
      ['entries', '9 people'],
      ['bills', 'Under ' + fewest],
      ['check', 'Nobody'],
    ]
  )
  assert.equal(rows.length, parts.length)
  assert.match(partsNote({ people: { ...empty, yes: 10 } }), /of the 10 people who said yes/)
  // While only a few said yes there is not even a "nobody".
  const few = { parts: null, people: { ...empty, yes: 2 } }
  assert.deepEqual(partRows(few), [])
  assert.match(partsNote(few), /So far 2 have/)
})

test('a meter warns before something is used up, and is never longer than full', () => {
  const limits = { answers: { used: 80, most: 100, reached: 1 }, help: { used: 130, most: 100, reached: 0 } }
  const emails = { used: 3, most: 300 }
  const rows = overview.meterRows({ limits, emails, space: { used: 20, most: 512 } })
  assert.deepEqual(
    rows.map(({ tight }) => tight),
    [true, true, false, false]
  )
  assert.equal(rows[1].share, 1)
  assert.match(rows[0].note, /once in 4 weeks/)
  assert.match(rows[1].note, /No account/)
  // Without an answer about the room there is no row for it.
  assert.equal(overview.meterRows({ limits, emails, space: null }).length, 3)
})

test('the last 7 days in words', () => {
  const { speedOf, weekRows } = overview
  assert.deepEqual([0, 50, 51, 3000, 3001].map(speedOf), ['ms50', 'ms50', 'ms100', 'ms3000', 'longer'])
  const quiet = weekRows({ days: [], speed: {} }, today).map(({ text }) => text)
  assert.deepEqual(quiet, ['Nothing was asked yet', 'None', 'None', 'Nobody asked too much'])
  // What is older than 7 days is not part of it.
  const days = [
    day('2026-12-26', { failed: 9 }),
    day('2026-12-27', { failed: 1 }),
    day(today, { refused: 2, braked: 1 }),
  ]
  const busy = weekRows({ days, speed: { ms50: 60, ms200: 36, longer: 4 } }, today).map(({ text }) => text)
  assert.deepEqual(busy, [
    'Half of all answers within 0.05 s, 95 of 100 within 0.2 s',
    '1 time',
    '2 times',
    '1 request too many at once',
  ])
})

test('of one person there is the last day, and never a time', () => {
  const { lastUse } = overview
  const used = (seen, more) => lastUse({ seen, devices: 1, ...more }, today)?.title
  assert.equal(used(today), 'Used the app today')
  assert.equal(used('2027-01-01'), 'Used the app yesterday')
  assert.equal(used('2026-12-29'), 'Used the app on Tuesday')
  assert.equal(used('2026-12-03'), 'Used the app on 3 December 2026')
  assert.equal(used(undefined), 'Not used lately')
  assert.equal(
    lastUse({ seen: today, devices: 2, app: '2.0.1 (fix 3)' }, today).text,
    'Signed in on 2 devices, version 2.0.1'
  )
  // Nothing about somebody who has never signed in, and nothing from a server that does not say.
  assert.equal(used(today, { invited: true }), undefined)
  assert.equal(lastUse({ seen: today }, today), null)
})

test('"Your privacy" names everything that is counted', () => {
  const words = JSON.stringify(privacy)
  assert.ok(words.includes(partsText))
  for (const { text } of parts) assert.ok(words.includes(text), text)
  assert.deepEqual([undefined, {}, { counted: false }, { counted: true }].map(isAsked), [false, false, true, true])
})

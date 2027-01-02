import test from 'node:test'
import assert from 'node:assert/strict'
import { aiLabel, aiLeft, aiState, switchedOff, whyNot } from '../src/features/assistant/words.js'
import { canExport, exportsLeft, exportsOff } from '../src/domain/exports.js'
import { shift } from '../src/domain/model.js'
import { accessText, asking, personStatus } from '../src/domain/people.js'
import * as rules from '../src/domain/rules.js'
import * as stopped from '../src/domain/stopped.js'

const today = '2027-01-02' // a Saturday
const { allowedNow, createRules, numbers, switches, undoOf, withChange } = rules
/** The same numbers in every run. */
function dice(seed) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return { next, pick: (list) => list[Math.floor(next() * list.length)] }
}

test('without rules everything is on, with the numbers from the start', () => {
  for (const nothing of [{}, { all: null, own: null }, { all: {}, own: {} }]) {
    const { switches, most, total } = allowedNow(nothing, today)
    assert.deepEqual(switches, { ai: { on: true }, reports: { on: true } })
    assert.deepEqual(most, { answers: 5, help: 20, reports: 2 })
    assert.deepEqual(total, { answers: 100, help: 100 })
  }
})

test('any "off" wins, and the longer one says until when', () => {
  const ai = (all, own) => allowedNow({ all: { off: { ai: all } }, own: { off: { ai: own } } }, today).switches.ai
  const week = { until: '2027-01-09' }
  const month = { until: '2027-02-01' }
  assert.deepEqual(ai(undefined, undefined), { on: true })
  assert.deepEqual(ai(week, undefined), { on: false, by: 'all', until: '2027-01-09' })
  assert.deepEqual(ai(week, month), { on: false, by: 'own', until: '2027-02-01' })
  assert.deepEqual(ai(month, week), { on: false, by: 'all', until: '2027-02-01' })
  // Without a day it has no end, which is longer than any.
  assert.deepEqual(ai({}, month), { on: false, by: 'all' })
  assert.deepEqual(ai(month, {}), { on: false, by: 'own' })
  // On the day itself it is on again.
  assert.deepEqual(ai({ until: today }, undefined), { on: true })
  assert.equal(ai({ until: '2027-01-03' }, undefined).on, false)
  assert.deepEqual(ai({ until: '2026-01-01' }, week), { on: false, by: 'own', until: '2027-01-09' })
})

test('the number of one person comes before that of everyone, in both directions', () => {
  const most = (all, own) => allowedNow({ all: { most: all }, own: { most: own } }, today).most.answers
  assert.equal(most({ answers: 8 }, {}), 8)
  assert.equal(most({ answers: 8 }, { answers: 3 }), 3)
  assert.equal(most({ answers: 8 }, { answers: 30 }), 30)
  assert.equal(most({}, { help: 1 }), 5)
  // What everybody has together is never for one person to say.
  assert.equal(allowedNow({ own: { total: { answers: 1 } } }, today).total.answers, 100)
})

test('counting begins with the day, and for reports on Monday', () => {
  assert.deepEqual(rules.periodOf('answers', today), { from: today, next: '2027-01-03' })
  assert.deepEqual(rules.periodOf('reports', today), { from: '2026-12-28', next: '2027-01-04' })
  assert.deepEqual(rules.periodOf('reports', '2026-12-28'), { from: '2026-12-28', next: '2027-01-04' })
})

test('the buttons go up and down without an end that is passed', () => {
  for (const { most, highest, total, highestTotal } of Object.values(numbers))
    for (const [start, end] of [[most, highest], ...(total ? [[total, highestTotal]] : [])]) {
      let value = start
      for (let i = 0; i < 40; i++) {
        const next = rules.nextNumber(value, 1, end)
        assert.ok(next > value || value === end)
        // One step back is where it came from.
        if (next !== value) assert.equal(rules.nextNumber(next, -1, end), value)
        value = next
      }
      assert.equal(value, end)
      for (let i = 0; i < 40; i++) value = rules.nextNumber(value, -1, end)
      assert.equal(value, 1)
    }
  // Also from a number that is not one of the steps.
  assert.deepEqual([rules.nextNumber(13, 1, 50), rules.nextNumber(13, -1, 50)], [15, 12])
})

/** Anything the super admin can tap. */
function anyChange({ next, pick }, forAll) {
  if (next() < 0.5) {
    const on = next() < 0.4
    const until = !on && next() < 0.6 ? shift(today, 1 + Math.floor(next() * 300)) : undefined
    return { switch: pick(switches).id, on, ...(until ? { until } : {}) }
  }
  const number = pick(Object.keys(numbers))
  const { highest, total, highestTotal } = numbers[number]
  const value = (end) => (next() < 0.2 ? null : 1 + Math.floor(next() * end))
  return forAll && total && next() < 0.4 ? { number, total: value(highestTotal) } : { number, most: value(highest) }
}

test('5000 changes in any order: every Undo leads back, and nobody gets more than was allowed', () => {
  const random = dice(20270102)
  let all
  let own
  const clean = (x) => ({ off: {}, most: {}, total: {}, ...x })
  for (let i = 0; i < 5000; i++) {
    const forAll = random.next() < 0.5
    const before = forAll ? all : own
    const change = anyChange(random, forAll)
    const after = withChange(before, change)
    assert.deepEqual(withChange(after, undoOf(before, change)), clean(before), JSON.stringify(change))
    assert.ok(rules.changeText(before, change).length > 3)
    if (forAll) all = after
    else own = after
    const now = allowedNow({ all, own }, shift(today, Math.floor(random.next() * 400)))
    for (const { id } of switches) {
      // Nothing is on that somebody switched off for good.
      if ([all, own].some((list) => list?.off[id] && !list.off[id].until)) assert.equal(now.switches[id].on, false)
      if (![all, own].some((list) => list?.off[id])) assert.equal(now.switches[id].on, true)
    }
    for (const [id, { highest }] of Object.entries(numbers)) assert.ok(now.most[id] >= 1 && now.most[id] <= highest)
    assert.equal(rules.hasRules(own), !!rules.rulesText(own, today), JSON.stringify(own))
  }
})

test('the words say what happened, and for how long', () => {
  const text = (before, change) => rules.changeText(before, change)
  assert.equal(text(null, { switch: 'ai', on: false }), 'AI: off')
  assert.equal(
    text(null, { switch: 'reports', on: false, until: '2027-01-09' }),
    'Reports as files: off until 9 January'
  )
  assert.equal(text({ most: { reports: 2 } }, { number: 'reports', most: 6 }), 'Reports: 6 a week, before 2')
  assert.equal(text(null, { number: 'answers', total: 50 }), 'AI answers: 50 a day for everyone together')
  assert.equal(
    text({ most: { help: 7 } }, { number: 'help', most: null }),
    'AI suggestions: as from the start, before 7'
  )
  assert.equal(rules.changedText({ switch: 'reports', on: false }), 'Reports as files are off for everyone.')
  assert.equal(rules.rulesTitle(null, today), '')
  assert.equal(rules.rulesTitle({}, today), 'Everything is on')
  assert.equal(rules.rulesTitle({ off: { ai: {} } }, today), 'AI is off for everyone')
  assert.equal(
    rules.rulesTitle({ off: { ai: {}, reports: {} } }, today),
    'AI and Reports as files are off for everyone'
  )
  assert.equal(rules.rulesText({ off: { ai: { until: today } }, most: { reports: 1 } }, today), '1 report a week')
})

// ---- What the person sees

const info = (change = {}) => ({
  settings: { on: true, cloud: true },
  cloud: { ready: true, reason: '' },
  left: { answers: { left: 4, most: 5, next: '2027-01-03' } },
  ...change,
})
test('the assistant says what is left, and why it is off', () => {
  const left = (n) => info({ left: { answers: { left: n, most: 5, next: '2027-01-03' } } })
  assert.deepEqual(
    [4, 2, 1, 0].map((n) => aiLabel(left(n))),
    ['AI on', '2 AI answers left', '1 AI answer left', 'AI again tomorrow']
  )
  assert.equal(aiLeft(left(3)), '3 of 5 AI answers left today.')
  // A server from before this says nothing about it.
  const old = info({ left: undefined })
  assert.deepEqual([aiLabel(old), aiLeft(old)], ['AI on', ''])
  const off = info({ cloud: { ready: false, reason: 'switched', by: 'own', until: '2027-01-09' } })
  assert.equal(aiState(off), 'switched')
  assert.equal(switchedOff(off), 'AI is switched off for your account until Saturday 9 January.')
  assert.equal(switchedOff(info()), '')
  assert.equal(aiState(info({ cloud: { ready: false, reason: 'no-key' } })), 'missing')
  for (const reason of ['switched', 'person']) assert.doesNotMatch(whyNot(reason), /set up|cannot be reached/)
})

test('reports that are off are not "used up"', () => {
  const state = { left: 2, most: 2, next: '2027-01-04', again: [] }
  const month = { from: '2026-12-01', to: '2026-12-31' }
  assert.equal(exportsOff(state), '')
  assert.ok(canExport(state, month))
  const off = { ...state, left: 0, off: { by: 'all', until: '2027-01-09' } }
  assert.match(exportsOff(off), /^Reports as files are switched off until Saturday 9 January\. You can still save/)
  assert.ok(!canExport({ ...off, again: [month] }, month))
  assert.equal(exportsLeft(state, month), '2 of 2 left this week.')
})

test('a suspended account is open again on its day', () => {
  const { stoppedNow, suspendedText, pausedUntil, lockedText } = stopped
  const now = { kind: 'suspended', until: '2027-01-09' }
  assert.equal(stoppedNow(undefined, today), undefined)
  assert.equal(stoppedNow(now, '2027-01-08'), now)
  assert.equal(stoppedNow(now, '2027-01-09'), undefined)
  assert.ok(stoppedNow({ kind: 'locked' }, '2099-01-01'))
  assert.equal(suspendedText(now), 'This account is suspended until Saturday 9 January.')
  assert.equal(suspendedText({ words: 'Talk to me.' }), 'This account is suspended. Talk to me.')
  assert.match(pausedUntil(now), /^Until Saturday 9 January\./)
  assert.match(pausedUntil({}), /lifts it/)
  assert.match(lockedText(true), /Forgot your password\?/)
  assert.doesNotMatch(lockedText(false), /Forgot your password\?/)
  for (const { until } of stopped.stopChoices(today)) assert.ok(!until || until > today)
})

test('the list of people says who is kept out, and who waits for an answer', () => {
  const review = { text: 'Please', at: '2027-01-02T10:00' }
  const people = [
    { on: true, email: 'a@example.test' },
    { on: false, stopped: { kind: 'suspended', until: '2027-01-09' } },
    { on: false, stopped: { kind: 'suspended', review } },
    { on: false, stopped: { kind: 'locked' } },
  ]
  assert.equal(accessText(people), '1 can sign in, 2 suspended, 1 locked')
  assert.deepEqual(people.map(personStatus), [
    'a@example.test',
    'Suspended until 9 January',
    'Asks for a review',
    'Locked',
  ])
  assert.deepEqual(asking(people), [people[2]])
})

// ---- The store of the super admin page

/** A pretend server that keeps the rules as the real one does, and can be slow or say no. */
function pretend() {
  const kept = { '': { revision: 0 } }
  const calls = []
  let hold = null
  let me = { id: 'boss' }
  const shown = (id) => ({ revision: 0, off: {}, most: {}, total: {}, ...kept[id] })
  const answer = (id) => {
    const people = Object.keys(kept).filter((key) => key && rules.hasRules(kept[key]))
    const used = { answers: 0, help: 0 }
    return { ...shown(id), used, ...(id ? {} : { people: people.map((key) => ({ id: key, ...shown(key) })) }) }
  }
  return {
    kept,
    calls,
    get: () => ({ me }),
    become: (id) => (me = id ? { id } : null),
    wait() {
      let go
      hold = new Promise((done) => (go = done))
      return () => ((hold = null), go())
    },
    async call(path, { method = 'GET', body, headers } = {}) {
      const id = /people\/(\w+)\//.exec(path)?.[1] ?? ''
      calls.push(method + ' ' + path)
      await hold
      if (method === 'GET') return { data: answer(id) }
      if (body.fail) throw Object.assign(Error('No connection.'), { status: 0 })
      if (headers['If-Match'] !== `"${shown(id).revision}"`) throw Object.assign(Error('Changed.'), { status: 412 })
      kept[id] = { ...withChange(kept[id], body), revision: shown(id).revision + 1 }
      return { data: answer(id) }
    },
  }
}

test('a tap shows at once, and many taps end where the last one was', async () => {
  const server = pretend()
  const store = createRules(server)
  await store.load()
  const go = server.wait()
  const seen = []
  store.subscribe(() => seen.push(store.get().all.most.answers))
  const all = [6, 7, 8, 9].map((most) => store.change('', { number: 'answers', most }))
  assert.equal(store.get().all.most.answers, 9)
  go()
  const undo = await Promise.all(all)
  assert.deepEqual(undo[0], { number: 'answers', most: null })
  assert.equal(server.kept[''].most.answers, 9)
  // No answer on its way shows an older number for a moment.
  assert.deepEqual(seen.slice(0, 4), [6, 7, 8, 9])
  assert.ok(
    seen.slice(4).every((value) => value === 9),
    String(seen)
  )
  await store.change('', undo[0])
  assert.equal(store.get().all.most.answers, undefined)
})

test('what the server refuses is taken back', async () => {
  const server = pretend()
  const store = createRules(server)
  await store.load()
  await assert.rejects(store.change('', { switch: 'ai', on: false, fail: true }), /No connection/)
  assert.deepEqual(store.get().all.off, {})
  // Somebody changed it on another device.
  server.kept[''] = withChange({}, { switch: 'reports', on: false })
  server.kept[''].revision = 5
  await assert.rejects(store.change('', { switch: 'ai', on: false }), { status: 412 })
  assert.deepEqual(store.get().all.off, { reports: {} })
  await store.change('', { switch: 'ai', on: false })
  assert.deepEqual(server.kept[''].off, { reports: {}, ai: {} })
})

test('one person gets what everyone has again, and nothing of it is left', async () => {
  const server = pretend()
  const store = createRules(server)
  await Promise.all([store.load(), store.load('mira')])
  for (const change of [
    { switch: 'ai', on: false },
    { number: 'reports', most: 7 },
    { number: 'help', most: 7 },
  ])
    await store.change('mira', change)
  await store.load()
  assert.equal(rules.rulesText(store.get().own.mira, today), 'AI off, 7 reports a week, 7 AI suggestions a day')
  await store.same('mira')
  assert.ok(!rules.hasRules(server.kept.mira))
  await store.load()
  assert.deepEqual(store.get().own, {})
})

test('nobody else sees what the super admin has read', async () => {
  const server = pretend()
  const store = createRules(server)
  await store.change('', { switch: 'ai', on: false }).catch(() => {})
  await store.load()
  assert.ok(store.get().all)
  server.become('asha')
  assert.equal(store.get().all, null)
  // An answer that arrives after the accounts were switched is thrown away.
  server.become('boss')
  const go = server.wait()
  const late = store.load()
  server.become('asha')
  go()
  await late
  assert.equal(store.get().all, null)
  server.become(null)
  assert.equal(store.get().all, null)
})

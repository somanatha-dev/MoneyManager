// The first page of the super admin page: whether anything needs a look, how many people use the app, which parts of it,
// and how much of the free services is left. It is made of totals. Nothing in it is about one person's money.
import { fewest, parts } from './counted.js'
import { label, shift, weekStart } from './model.js'
import { firstName } from './people.js'
import { isTight, spaceText } from './reports.js'
import { numbers, nowText } from './rules.js'

/** The chart shows so many days, or so many weeks. */
export const daysShown = 28
export const weeksShown = 26

/** How long an answer took, in milliseconds, up to `most`. */
export const speeds = [
  { id: 'ms50', most: 50 },
  { id: 'ms100', most: 100 },
  { id: 'ms200', most: 200 },
  { id: 'ms500', most: 500 },
  { id: 'ms1000', most: 1000 },
  { id: 'ms3000', most: 3000 },
  { id: 'longer', most: Infinity },
]
export const speedOf = (ms) => speeds.find(({ most }) => ms <= most).id
/** So many wrong passwords on one day are not only somebody who forgot theirs. */
export const manyRefused = 50

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`
export const peopleText = (n) => many(n, 'person', 'people')

// ---- What needs a look. The server finds it, and here are the words.

const looks = {
  review: ({ name }) => ({
    icon: 'mail',
    title: `${firstName(name)} asks for a review`,
    text: 'They are suspended, and wrote to you',
  }),
  email: () => ({ icon: 'mail', title: 'No emails can be sent', text: 'Nobody gets a code for a forgotten password', page: 'Health' }),
  space: () => ({ icon: 'layers', title: 'The database fills up', text: 'When it is full, nobody can save any more', page: 'Health' }),
  reports: ({ count }) => ({
    icon: 'alert',
    title: many(count, 'new error report', 'new error reports'),
    text: 'Something broke for somebody',
    page: 'Health',
  }),
  ai: () => ({
    icon: 'spark',
    title: 'AI was used up three days in a row',
    text: 'You can give everybody more, or each account less',
    page: 'Controls',
  }),
  refused: ({ count }) => ({
    icon: 'key',
    title: `${count} wrong passwords in a day`,
    text: 'Somebody may be guessing. It is slowed down by itself',
    page: 'Health',
  }),
}
/** Each with the page or the person it leads to. Of something that this app has no words for it says nothing. */
export const lookRows = ({ look }) =>
  look.flatMap((item) => (looks[item.id] ? [{ id: item.id, person: item.person, ...looks[item.id](item) }] : []))
/** The one thing to know, above everything else. */
export function overviewTitle(data) {
  if (!data) return ''
  const [first, ...others] = lookRows(data)
  return first ? (others.length ? `${others.length + 1} things need a look` : first.title) : 'Everything works'
}

// ---- People

const longDay = (day) => label(day, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = (day) => label(day, { day: 'numeric', month: 'short' })
/** Every one of `days`, also those that nobody counted yet. `value` takes the number out of what is known about it. */
const pointsOf = (days, known, name, value) =>
  days.map((day) => {
    const found = known.get(day)
    return { key: day, name: name(day), amount: found ? value(found) : null, ...(found ? {} : { none: 'not counted yet' }) }
  })
const lastDays = (today) => Array.from({ length: daysShown }, (_, i) => shift(today, i - daysShown + 1))

/** For the chart: how many people used the app, for each day or for each week. */
export function peopleChart({ days, weeks }, today, byWeek) {
  if (!byWeek) {
    const list = lastDays(today)
    const known = new Map(days.map((item) => [item.day, item]))
    return {
      points: pointsOf(list, known, (day) => (day === today ? 'Today' : longDay(day)), ({ active }) => active),
      axis: [[0, shortDay(list[0])], [13, shortDay(list[13])], [daysShown - 1, 'Today']],
    }
  }
  const last = weekStart(today)
  const list = Array.from({ length: weeksShown }, (_, i) => shift(last, (i - weeksShown + 1) * 7))
  const known = new Map(weeks.map((item) => [item.from, item]))
  const month = (day) => label(day, { month: 'short' })
  return {
    points: pointsOf(list, known, (day) => (day === last ? 'This week' : `Week from ${shortDay(day)}`), ({ active }) => active),
    axis: [[0, month(list[0])], [12, month(list[12])], [weeksShown - 1, 'Now']],
  }
}
export const chartNames = ['4 weeks', 'Half a year']
/** The three small numbers below the chart. */
export const peopleFacts = ({ people }) => [
  ['Today', people.today],
  ['4 weeks', people.month],
  [people.all === 1 ? 'Account' : 'Accounts', people.all],
]
/** Before there is a chart worth looking at. */
export const sinceText = ({ since }, today) =>
  since && since > shift(today, -6) ? `Counted since ${since === today ? 'today' : longDay(since)}.` : ''

// ---- What they use

/**
 * Each part with its share of those who said yes. Without a number there are some, but too few to say how many. While only
 * a few said yes there is nothing.
 */
export const partRows = ({ parts: used, people }) =>
  (used ? parts : [])
    .map(({ id, name, icon }) => {
      const count = used[id]
      const text = count === null ? `Under ${fewest}` : count ? peopleText(count) : 'Nobody'
      const share = count === null ? 0.1 : count / Math.max(people.yes, 1)
      return { id, name, icon, count, text, share: Math.min(1, share) }
    })
    .sort((a, b) => b.share - a.share)
export function partsNote({ people }) {
  if (people.yes >= fewest) return `In the last 7 days, of the ${peopleText(people.yes)} who said yes. Never what for.`
  const so = people.yes === 1 ? 'one person has' : people.yes ? `${people.yes} have` : 'nobody has'
  return `Everybody is asked once whether this may be counted. Once ${fewest} people have said yes, you see it here. So far ${so}. With fewer it would tell on them.`
}

// ---- What is free

/** From here on a meter warns. */
const tightFrom = 0.8
const meter = (icon, name, { used, most }, text, note) => ({
  ...{ icon, name, text, note },
  share: Math.min(1, used / most),
  tight: used / most >= tightFrom,
})
const timesText = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
/** In the last 4 weeks. */
const reachedText = (reached) =>
  reached ? `An account’s limit was reached ${timesText(reached)} in 4 weeks` : 'No account reached its limit in 4 weeks'
export function meterRows({ limits, emails, space }) {
  const icons = { answers: 'spark', help: 'bulb' }
  const ai = ['answers', 'help'].map((id) => {
    const { used, most, reached } = limits[id]
    return meter(icons[id], numbers[id].name, { used, most }, `${used} of ${most} ${nowText(id)}`, reachedText(reached))
  })
  return [
    ...ai,
    meter('mail', 'Emails', emails, `${emails.used} of ${emails.most} in 24 hours`),
    ...(space ? [{ ...meter('layers', 'Database', space, spaceText(space).replace(' used', '')), tight: isTight(space) }] : []),
  ]
}

// ---- Health

/** For the chart: how often something broke on each day. */
export function brokeChart({ days }, today) {
  const list = lastDays(today)
  const known = new Map(days.map((item) => [item.day, item]))
  return {
    points: pointsOf(list, known, (day) => (day === today ? 'Today' : longDay(day)), ({ broke }) => broke),
    axis: [[0, shortDay(list[0])], [13, shortDay(list[13])], [daysShown - 1, 'Today']],
  }
}
export const brokeText = (n) => (n ? many(n, 'report', 'reports') : 'nothing')
const sumOf = (list, name) => list.reduce((sum, item) => sum + item[name], 0)
/** The time within which so many of all answers came. */
function within(speed, share) {
  const all = speeds.reduce((sum, { id }) => sum + (speed[id] ?? 0), 0)
  let so = 0
  for (const { id, most } of speeds) {
    so += speed[id] ?? 0
    if (so >= all * share) return most === Infinity ? 'more than 3 s' : `${most / 1000} s`
  }
  return ''
}
/** What the server noticed in the last 7 days. */
export function weekRows({ days, speed }, today) {
  const week = days.filter(({ day }) => day > shift(today, -7))
  const [refused, braked, failed] = ['refused', 'braked', 'failed'].map((name) => sumOf(week, name))
  const asked = Object.values(speed).reduce((sum, n) => sum + n, 0)
  return [
    {
      icon: 'bolt',
      name: 'Speed',
      text: asked ? `Half of all answers within ${within(speed, 0.5)}, 95 of 100 within ${within(speed, 0.95)}` : 'Nothing was asked yet',
      tone: '',
    },
    { icon: 'laptop', name: 'Failed requests', text: failed ? many(failed, 'time', 'times') : 'None', tone: failed ? 'warn' : 'good' },
    { icon: 'key', name: 'Wrong passwords and codes', text: refused ? many(refused, 'time', 'times') : 'None', tone: '' },
    { icon: 'pause', name: 'Slowed down', text: braked ? `${many(braked, 'request', 'requests')} too many at once` : 'Nobody asked too much', tone: '' },
  ]
}

// ---- About one person, on the page People

/** "today", "yesterday", "on Monday" or "on 3 December". */
function dayText(day, today) {
  if (day === today) return 'today'
  if (day === shift(today, -1)) return 'yesterday'
  if (day > shift(today, -7)) return 'on ' + label(day, { weekday: 'long' })
  const isThisYear = day.slice(0, 4) === today.slice(0, 4)
  return 'on ' + label(day, { day: 'numeric', month: 'long', ...(isThisYear ? {} : { year: 'numeric' }) })
}
/** When somebody used the app the last time, and with what. Nothing about somebody who has never signed in. */
export function lastUse({ seen, devices, app, invited, erasedOn }, today) {
  if (invited || erasedOn || devices === undefined) return null
  const where = devices ? `Signed in on ${many(devices, 'device', 'devices')}` : 'Signed in nowhere'
  return {
    title: seen ? 'Used the app ' + dayText(seen, today) : 'Not used lately',
    text: where + (app ? `, version ${app.replace(/ .*/, '')}` : ''),
  }
}

// ---- Reading it

const nothing = { data: null, problem: '' }

/** What was read last stays in memory, so the page is there at once the next time. `account` is from createAccount. */
export function createOverview(account) {
  let state = nothing
  let reader = ''
  const listeners = new Set()
  function set(next) {
    state = next
    for (const listener of listeners) listener()
  }
  const me = () => account.get().me?.id ?? ''
  return {
    // Never what somebody else has read on this device.
    get: () => (reader === me() ? state : nothing),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async load() {
      const who = me()
      const old = reader === who ? state : nothing
      let next
      try {
        next = { data: (await account.call('/admin/overview')).data, problem: '' }
      } catch (error) {
        next = { ...old, problem: error.message }
      }
      if (me() !== who) return
      reader = who
      set(next)
    },
  }
}

// What the super admin can switch off or limit, for everyone or for one person. The server and both apps ask here, so they
// always agree. Nothing that saves an entry is ever in this list: the apps would lose what the server refuses.
import { label, shift, weekStart } from './model.js'

/** Each is on until somebody switches it off. `numbers` are the limits that go with it. */
export const switches = [
  {
    id: 'ai',
    name: 'AI',
    icon: 'spark',
    text: 'Open questions, suggestions and insights',
    numbers: ['answers', 'help'],
  },
  {
    id: 'reports',
    name: 'Reports as files',
    icon: 'download',
    text: 'PDF and Excel, under Export',
    numbers: ['reports'],
  },
]
/**
 * `most` is for one account, and `total` for everybody together, because the free AI has only so much for a day. `highest`
 * is as far as each can be raised.
 */
export const numbers = {
  answers: { name: 'AI answers', text: 'Open questions in the chat', per: 'day', most: 5, highest: 50, total: 100, highestTotal: 200 },
  help: { name: 'AI suggestions', text: 'Categories, icons, insights and explanations', per: 'day', most: 20, highest: 100, total: 100, highestTotal: 200 },
  reports: { name: 'Reports', text: 'The same days as PDF and as Excel count once', per: 'week', most: 2, highest: 50 },
}
/** Which switch a number belongs to. */
export const switchOf = (number) => switches.find((item) => item.numbers.includes(number)).id

// ---- What counts

/** One that is off for a while is on again by itself, from that day on. */
const offIn = (rules, id, today) => {
  const off = rules?.off?.[id]
  return off && !(off.until && off.until <= today) ? off : null
}
/** Without what is over. */
export const current = (rules, today) => ({
  ...rules,
  off: Object.fromEntries(Object.entries(rules?.off ?? {}).filter(([id]) => offIn(rules, id, today))),
})
/** The one that lasts longer. Without a day it lasts until somebody switches it on. */
const longer = (a, b) => (!a || !b ? a || b : !a.until || (b.until && a.until >= b.until) ? a : b)

/**
 * What one person may do today. `all` and `own` are the rules for everyone and for this person, or nothing. Any "off" wins.
 * For a number, the person's own counts first. Nothing of it is ever stored, so switching something on again for everyone
 * leaves a person as they were.
 */
export function allowedNow({ all, own }, today) {
  const on = {}
  for (const { id } of switches) {
    const [forAll, forOne] = [offIn(all, id, today), offIn(own, id, today)]
    const off = longer(forAll, forOne)
    on[id] = off ? { on: false, by: off === forOne ? 'own' : 'all', ...(off.until ? { until: off.until } : {}) } : { on: true }
  }
  const most = {}
  const total = {}
  for (const [id, number] of Object.entries(numbers)) {
    most[id] = own?.most?.[id] ?? all?.most?.[id] ?? number.most
    if (number.total) total[id] = all?.total?.[id] ?? number.total
  }
  return { switches: on, most, total }
}
/** The day on which counting began, and the one on which it begins again. Weeks go from Monday to Sunday. */
export function periodOf(number, today) {
  const from = numbers[number].per === 'day' ? today : weekStart(today)
  return { from, next: shift(from, numbers[number].per === 'day' ? 1 : 7) }
}

// ---- Changing them

/**
 * The rules after a change: `{ switch, on, until }`, `{ number, most }` or `{ number, total }`. Without a value a number goes
 * back to what it was from the start, or to what everyone has.
 */
export function withChange(rules, change) {
  const next = { off: { ...rules?.off }, most: { ...rules?.most }, total: { ...rules?.total } }
  if (change.switch) {
    if (change.on) delete next.off[change.switch]
    else next.off[change.switch] = change.until ? { until: change.until } : {}
    return next
  }
  const kind = 'total' in change ? 'total' : 'most'
  if (change[kind] == null) delete next[kind][change.number]
  else next[kind][change.number] = change[kind]
  return next
}
/** What leads back to how it was before. */
export function undoOf(rules, change) {
  if (change.switch) {
    const off = rules?.off?.[change.switch]
    return { switch: change.switch, on: !off, ...(off?.until ? { until: off.until } : {}) }
  }
  const kind = 'total' in change ? 'total' : 'most'
  return { number: change.number, [kind]: rules?.[kind]?.[change.number] ?? null }
}
export const hasRules = (rules) =>
  ['off', 'most', 'total'].some((kind) => Object.keys(rules?.[kind] ?? {}).length > 0)

/** Nobody wants to tap fifty times, so the steps grow. */
const ladder = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200]
export function nextNumber(value, way, highest) {
  const steps = ladder.filter((step) => step <= highest)
  return way > 0 ? (steps.find((step) => step > value) ?? highest) : (steps.findLast((step) => step < value) ?? 1)
}
/** For how long something can be switched off with one tap. Without a day it is until somebody switches it on again. */
export const offChoices = (today) => [
  { name: 'Until I switch it on' },
  { name: 'Until tomorrow', until: shift(today, 1) },
  { name: 'For a week', until: shift(today, 7) },
  { name: 'For a month', until: shift(today, 30) },
]

// ---- Words

const longDay = (day) => label(day, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = (day) => label(day, { day: 'numeric', month: 'long' })
/** In the middle of a sentence. */
const inText = (number) => numbers[number].name.replace(/^Reports/, 'reports')
export const perText = (number) => (numbers[number].per === 'day' ? 'a day' : 'a week')
export const nowText = (number) => (numbers[number].per === 'day' ? 'today' : 'this week')

/** Under a switch of the super admin page. */
export const offText = ({ until } = {}) => (until ? 'Off until ' + longDay(until) : 'Off until you switch it on')
/** One line for the history, such as "AI: off until 9 January". It is kept the way it was said then. */
export function changeText(before, change) {
  if (change.switch) {
    const { name } = switches.find(({ id }) => id === change.switch)
    return name + ': ' + (change.on ? 'on' : change.until ? 'off until ' + shortDay(change.until) : 'off')
  }
  const { name } = numbers[change.number]
  const kind = 'total' in change ? 'total' : 'most'
  const [old, now] = [before?.[kind]?.[change.number], change[kind]]
  const whole = kind === 'total' ? ' for everyone together' : ''
  return `${name}: ${now == null ? 'as from the start' : `${now} ${perText(change.number)}${whole}`}${old ? `, before ${old}` : ''}`
}
/** What is different for one person, in short, or nothing. `today` leaves out what is over. */
export function rulesText(own, today) {
  const off = switches
    .filter(({ id }) => offIn(own, id, today))
    .map(({ id, name }) => `${name} off${own.off[id].until ? ' until ' + shortDay(own.off[id].until) : ''}`)
  const most = Object.entries(own?.most ?? {}).map(([id, value]) => `${value} ${inText(id).replace(/s$/, value === 1 ? '' : 's')} ${perText(id)}`)
  return [...off, ...most].join(', ')
}
/** The one thing to know, above the page with the switches. */
export function rulesTitle(all, today) {
  if (!all) return ''
  const off = switches.filter(({ id }) => offIn(all, id, today)).map(({ name }) => name)
  return off.length ? off.join(' and ') + (off.length > 1 || off[0].startsWith('Reports') ? ' are' : ' is') + ' off for everyone' : 'Everything is on'
}
/** After a switch for everyone was tapped. */
export function changedText({ switch: id, on, until }) {
  const { name } = switches.find((item) => item.id === id)
  const verb = id === 'reports' ? 'are' : 'is'
  return `${name} ${verb} ${on ? 'on' : 'off'} for everyone${until ? ' until ' + shortDay(until) : ''}.`
}

// For the person. A switch or a limit must never look like something broken.

/** Why something is off, and until when. `state` is what allowedNow says about a switch. */
export function whyOff(id, { by, until }) {
  const what = id === 'reports' ? 'Reports as files are' : 'AI is'
  return `${what} switched off${by === 'own' ? ' for your account' : ''}${until ? ' until ' + longDay(until) : ' for now'}.`
}
/** "3 of 5 AI answers left today." */
export const leftText = (number, { left, most }) => `${left} of ${most} ${inText(number)} left ${nowText(number)}.`
/** How much of a number is used, for the super admin. */
export const usedText = (number, used, most) => `${used} of ${most} used ${nowText(number)}`

// ---- What the super admin does with them

const nothing = { all: null, own: {}, used: null, usedBy: {}, problem: '' }

/** What was read last stays in memory, so the page is there at once the next time. `account` is from createAccount. */
export function createRules(account) {
  let state = nothing
  let reader = ''
  let turn = Promise.resolve()
  /** Changes that are on their way. Until the last one is here, the page shows what was tapped. */
  let waiting = 0
  const listeners = new Set()
  function set(change) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  const me = () => account.get().me?.id ?? ''
  const pathOf = (id) => (id ? `/admin/people/${id}/rules` : '/admin/rules')
  const rulesOf = (id) => (id ? state.own[id] : state.all)
  const put = (id, rules) => set(id ? { own: { ...state.own, [id]: rules } } : { all: rules })
  function take(id, { used, people, ...rules }) {
    if (id) set({ own: { ...state.own, [id]: rules }, usedBy: { ...state.usedBy, [id]: used } })
    // Whoever is not in this list has none of their own, and their sheet asks again when it opens.
    else set({ all: rules, used, own: Object.fromEntries(people.map(({ id: who, ...own }) => [who, own])) })
  }
  /** Runs `work` and keeps what it finds, unless somebody else has signed in meanwhile. */
  async function reading(work) {
    const who = me()
    let news
    try {
      const found = await work()
      news = () => (found(), set({ problem: '' }))
    } catch (error) {
      news = () => set({ problem: error.message })
    }
    if (me() !== who) return
    if (reader !== who) state = nothing
    reader = who
    news()
  }
  const load = (id = '') =>
    reading(async () => {
      const { data } = await account.call(pathOf(id))
      return () => waiting || take(id, data)
    })

  /** Shows at once, and is taken back if the server says no. Gives back what leads to how it was. */
  function change(id, body) {
    const before = rulesOf(id)
    put(id, { ...before, ...withChange(before, body) })
    waiting++
    // One after another, because each change names the count that the one before it left.
    const now = turn.then(async () => {
      try {
        const headers = { 'If-Match': `"${rulesOf(id)?.revision ?? 0}"` }
        const { data } = await account.call(pathOf(id), { method: 'PATCH', body, headers })
        waiting--
        if (waiting) put(id, { ...rulesOf(id), revision: data.revision })
        else take(id, data)
      } catch (error) {
        waiting--
        put(id, { ...before, revision: rulesOf(id)?.revision })
        // Changed on another device in the meantime. The page says how it is now.
        if (error.status === 412) await load(id)
        throw error
      }
    })
    turn = now.catch(() => {})
    return now.then(() => undoOf(before, body))
  }
  return {
    // Never what somebody else has read on this device.
    get: () => (reader === me() ? state : nothing),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    load,
    change,
    /** One person gets what everyone has again. */
    async same(id) {
      const { off = {}, most = {} } = rulesOf(id) ?? {}
      await Promise.all([
        ...Object.keys(off).map((item) => change(id, { switch: item, on: true })),
        ...Object.keys(most).map((number) => change(id, { number, most: null })),
      ])
    },
  }
}

import { network } from './setup'
import { router, type Href } from 'expo-router'
import { act, screen } from 'expo-router/testing-library'
import { apply } from '@/domain/apply.js'
import { changesBetween } from '@/domain/changes.js'
import { changeEntry, clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { suggestCategory } from '@/domain/suggest.js'
import type { AnswerData, AssistantInfo, InsightData } from '@/features/assistant/types'
import { account } from '@/state/account'
import type { LedgerData } from '@/types'
import { find, open, pause, tap, type } from './phone'

// The assistant of someone who is signed in. This server gives prepared answers and never asks an AI.
const today = '2026-12-27'
const lunch = { id: 'lunch', type: 'expense', amount: 12000, date: today, time: '10:00', note: 'Lunch', cat: 'food' }
const opening = (): LedgerData => ({
  ...migrateLedger(fresh(today)),
  rows: [{ ...lunch, type: 'expense', level: 1, fixed: false }],
  goals: [{ id: 'laptop', name: 'Laptop', target: 8000000, monthly: 500000, saved: 1500000 }],
  hints: [],
})
const spent: AnswerData = {
  text: ['You spent ', { money: 12000 }, ' this month.'],
  metrics: [{ name: 'Spent', value: 12000, filter: { from: '2026-12-01', to: today, types: ['expense'] } }],
  follow: ['Where did most of my money go?'],
}
const tea = { note: 'Tea', date: today }
const prepared: AnswerData = {
  text: ['I read 1 expense. Check it before it is saved.'],
  proposal: {
    ...{ id: 'p1', kind: 'entries', state: 'open' },
    draft: {
      rows: [{ ...tea, id: 'tea', key: 'tea', type: 'expense', raw: '60', cat: 'food', level: 1, link: null }],
    },
  },
}

let ledger: LedgerData
let info: AssistantInfo
let answer: AnswerData
/** What AI gives when it is asked for something small. */
let small: { icon?: string | null; items?: InsightData[] | null; revision?: number; problem?: string }
let sent: { path: string; method: string; body: any }[]
/** Paths that are refused, with the status and the words. */
let refuse: Record<string, [status: number, message: string]>
/** Answers wait for this. */
let slowly: Promise<void>
let revision = 1

beforeEach(() => {
  ledger = opening()
  sent = []
  refuse = {}
  revision = 1
  answer = spent
  small = {}
  slowly = Promise.resolve()
  info = {
    settings: {
      ...{ on: true, cloud: false, automatic: false },
      ...{ history: true, suggest: true, observe: true, repeats: true },
    },
    cloud: { ready: false, reason: 'free-plan' },
    dismissed: [],
  }
  globalThis.fetch = jest.fn(async (url: string, { method = 'GET', body: text, signal }: RequestInit) => {
    const path = url.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text as string) : null
    const reply = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => reply({ data, meta: { asOf: clock(), revision, mark: 'l.' + revision } })
    if (method !== 'GET' && !path.startsWith('/auth')) sent.push({ path, method, body })
    if (refuse[path]) return reply({ error: { code: 'NO', message: refuse[path][1] } }, refuse[path][0])
    const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'Member', revision: 1 }
    if (path === '/auth/sessions') return done({ me, token: 'secret' })
    if (path.startsWith('/bootstrap')) return done({ me, preferences: {}, ledger })
    if (path === '/assistant') return done(info)
    if (path === '/assistant/settings') {
      info = { ...info, settings: { ...info.settings, ...body } }
      return done({ settings: info.settings, cloud: info.cloud })
    }
    if (path === '/assistant/turns') {
      // Like the real one, it gives up at once when it is told to stop.
      const stopped = new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('Aborted'))))
      await Promise.race([slowly, stopped])
      const turn = { id: 't' + sent.length, key: body.key, question: body.question, state: 'done', answer, revision }
      return done({ turn, conversation: { id: 'c1', title: body.question }, scope: {} })
    }
    if (path === '/assistant/icon') return done({ icon: small.icon, problem: small.problem })
    if (path === '/assistant/insights')
      return done(
        body.ask || info.settings.automatic
          ? { items: small.items ?? null, revision: small.revision ?? revision, problem: small.problem }
          : { items: null }
      )
    if (path === '/assistant/conversations') return done({ conversations: [{ id: 'c1', title: 'Spending', turns: 1 }] })
    const confirming = path.endsWith('/confirm')
    if (confirming || !path.startsWith('/assistant')) {
      const before = ledger
      ledger = apply(before, confirming ? ['/entries/batch', body] : [path, body, method.toLowerCase() as any], today)
      revision++
      return done({ changes: changesBetween(before, ledger) })
    }
    return done({})
  }) as any
})
// All tests are one phone, so whoever is signed in leaves first.
afterEach(() => account.signOut())

async function start(path = '/') {
  await open(path)
  await type('Email', 'asha@example.com')
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}
const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
const asked = () => sent.filter(({ path }) => path === '/assistant/turns').map(({ body }) => body.question)
async function ask(question: string) {
  await type('Ask a question', question)
  await tap('Send')
}

test('opening the app asks nothing, and a question is answered from the account', async () => {
  await start()
  expect(sent).toEqual([])
  await tap('Ask')
  expect(screen).toHavePathname('/ask')
  says('What would you like to know?')
  expect(asked()).toEqual([])
  await ask('How much did I spend this month?')
  expect(asked()).toEqual(['How much did I spend this month?'])
  says(/You spent ₹120 this month\./)
  saysNot(/[Pp]review|[Ss]ample/)
  await tap('Where did most of my money go?')
  expect(asked()).toHaveLength(2)
  expect(sent.at(-1)!.body).toMatchObject({ conversation: 'c1', scope: {} })
})

test('a question can be stopped, and its late answer is never shown', async () => {
  let release = () => {}
  slowly = new Promise((resolve) => (release = resolve))
  await start()
  await tap('Ask')
  await ask('How much did I spend this month?')
  says('Checking your entries…')
  await tap('Stop')
  says('Reply stopped.')
  release()
  await pause()
  saysNot(/You spent/)
  slowly = Promise.resolve()
  await tap('Retry')
  says(/You spent ₹120/)
})

test('a problem is told, and can be tried again', async () => {
  refuse['/assistant/turns'] = [429, 'Too many questions. Wait a minute.']
  await start()
  await tap('Ask')
  await ask('How much did I spend this month?')
  says('Too many questions. Wait a minute.')
  refuse = {}
  await tap('Retry')
  says(/You spent ₹120/)
  saysNot('Too many questions. Wait a minute.')
})

test('a prepared change is saved once, after it was checked', async () => {
  answer = prepared
  await start()
  await tap('Ask')
  await ask('60 tea today')
  expect(ledger.rows).toHaveLength(1)
  await tap('Review entries')
  says('Check these entries')
  await tap('Save entry')
  expect(sent.filter(({ path }) => path.includes('/entries') || path.includes('/confirm'))).toMatchObject([
    { path: '/assistant/proposals/p1/confirm', body: { entries: [{ type: 'expense', amount: 6000, cat: 'food' }] } },
  ])
  expect(ledger.rows).toHaveLength(2)
  expect(account.get().db!.rows).toHaveLength(2)
  says('Saved')
  expect(screen.queryAllByLabelText('Review entries')).toHaveLength(0)
})

test('a change that the server refuses can be checked again', async () => {
  answer = prepared
  refuse['/assistant/proposals/p1/confirm'] = [409, 'Your entries changed.']
  await start()
  await tap('Ask')
  await ask('60 tea today')
  await tap('Review entries')
  await tap('Save entry')
  expect(account.get().db!.rows).toHaveLength(1)
  expect(find('Review entries')).toBeTruthy()
})

test('hidden amounts cover the chat', async () => {
  await start()
  await tap('Ask')
  await ask('How much did I spend this month?')
  await tap('Back')
  await tap('Hide amounts')
  expect(screen.queryAllByLabelText('Ask')).toHaveLength(0)
  await act(async () => router.navigate('/ask' as Href))
  await pause()
  says('Your chat is covered')
  saysNot(/₹120/)
  await tap('Show amounts')
  says(/You spent ₹120/)
})

test('switched off, nothing is offered until it is switched on again', async () => {
  info.settings.on = false
  await start()
  expect(screen.queryAllByLabelText('Ask')).toHaveLength(0)
  await open('/ask')
  await pause(2500)
  says('The assistant is switched off')
  await tap('Switch on')
  expect(info.settings.on).toBe(true)
  says('What would you like to know?')
})

test('a server without an assistant leaves the rest of the app as it is', async () => {
  refuse['/assistant'] = [404, 'Not here.']
  await start()
  expect(screen.queryAllByLabelText('Ask')).toHaveLength(0)
  await tap('Add an entry')
  expect(screen.queryAllByLabelText('Describe entries')).toHaveLength(0)
  expect(find('Save')).toBeTruthy()
})

test('AI is only switched on after it was explained', async () => {
  await start('/profile')
  await tap(/^Assistant/)
  await tap('Use AI')
  says('Before you switch this on')
  expect(sent).toEqual([])
  await tap('Not now')
  expect(info.settings.cloud).toBe(false)
  await tap('Use AI')
  await tap('Switch on')
  expect(sent).toMatchObject([{ path: '/assistant/settings', method: 'PATCH', body: { cloud: true } }])
  says(/AI is not set up on this server yet/)
})

test('what the server still needs is shown as the server says it, or not at all', async () => {
  await start()
  await tap('Ask')
  says('What would you like to know?')
  saysNot(/Only you see this/)
  await act(async () => account.signOut())
  info.cloud = { ready: false, reason: 'no-key', hint: 'Do this on the server.' }
  await start()
  await tap('Ask')
  says('Only you see this, as the super admin. Do this on the server.')
})

test('what waits is sent as soon as the phone is connected again', async () => {
  await start()
  const server = globalThis.fetch
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed')
  }) as any
  const tea = { ...lunch, id: 'tea', type: 'expense', amount: 6000, note: 'Tea', level: 1, fixed: false } as const
  await act(async () => {
    account.save(['/entries/batch', { entries: [tea] }], changeEntry(account.get().db!, tea), 'Tea, ₹60.')
  })
  // Long enough that the next try by itself is far away.
  await pause(29000)
  says(/1 change will be sent/)
  globalThis.fetch = server
  // Also while something is open.
  await tap('Add an entry')
  await act(async () => network(false))
  await pause(100)
  expect(sent).toEqual([])
  await act(async () => network(true))
  await pause(500)
  expect(sent).toMatchObject([{ path: '/entries/batch', method: 'POST' }])
  expect(account.get()).toMatchObject({ waiting: [], offline: false })
})

/** The person has switched on AI, and the server can use it. */
function withAI() {
  info.settings.cloud = true
  info.cloud = { ready: true }
}
const open12000: AnswerData = {
  by: 'ai',
  text: ['Skipping lunch out four times keeps about ', { money: 48000 }, ' with you.'],
  metrics: [
    { name: 'Kept with four fewer lunches', value: 48000, how: [{ money: 12000 }, ' × 4'] },
    { name: 'Share of lunch', value: null, shown: '40%' },
  ],
}

test('an open answer says that AI wrote it, and shows how its figures were worked out', async () => {
  withAI()
  answer = open12000
  await start()
  await tap('Ask')
  expect(find('AI on. Assistant settings')).toBeTruthy()
  says(/^Ask anything about your money/)
  await ask('How can I spend less on eating out?')
  says('Answered with AI')
  says(/keeps about ₹480 with you/)
  says('₹120 × 4')
  says('40%')
  expect(screen.queryAllByLabelText('Ask AI instead')).toHaveLength(0)
})

test('AI can be asked about something the app has answered itself', async () => {
  withAI()
  await start()
  await tap('Ask')
  await ask('How much did I spend this month?')
  saysNot('Answered with AI')
  expect(sent.at(-1)!.body.ai).toBeFalsy()
  answer = open12000
  await tap('Ask AI instead')
  expect(asked()).toEqual(['How much did I spend this month?', 'How much did I spend this month?'])
  expect(sent.at(-1)!.body.ai).toBe(true)
  says('Answered with AI')
})

test('without AI nothing claims that AI is at work', async () => {
  await start()
  await tap('Ask')
  expect(find('Without AI. Assistant settings')).toBeTruthy()
  await ask('How much did I spend this month?')
  expect(screen.queryAllByLabelText('Ask AI instead')).toHaveLength(0)
  answer = { ...spent, notice: 'rules' }
  await ask('biggest expense of my flatmates')
  says(/^This comes from fixed rules/)
  await open('/reports')
  await pause(2500)
  says('AI insights')
  says(/this server cannot use it yet/)
  expect(screen.queryAllByLabelText('Find insights')).toHaveLength(0)
  expect(sent.filter(({ path }) => /icon|insights/.test(path))).toEqual([])
})

/** The small questions for AI. */
const wondered = (path: string) => sent.filter((call) => call.path === '/assistant/' + path).map(({ body }) => body)

test('AI picks an icon by itself after a pause, and never replaces one that was picked by hand', async () => {
  withAI()
  info.settings.automatic = true
  small = { icon: 'paw' }
  await start()
  await tap('Add an entry')
  await tap('9')
  await tap('What was it for?')
  // Someone who is still typing is not waited for.
  for (const words of ['Bru', 'Brun', 'Bruno']) {
    await type('Find or type something new', words)
    await pause(200)
  }
  expect(wondered('icon')).toEqual([])
  await pause()
  expect(wondered('icon')).toEqual([{ name: 'Bruno', automatic: true }])
  says('Icon picked by AI')
  // Another name is another question, and a picture chosen by hand stays.
  await type('Find or type something new', 'Rocky')
  saysNot('Icon picked by AI')
  await tap(/^Use the .+ icon$/)
  await pause(2500)
  expect(wondered('icon')).toHaveLength(1)
  // Nobody hears that a question they did not ask had no answer.
  small = { icon: null, problem: 'minute' }
  await type('Find or type something new', 'Simba')
  await pause()
  expect(wondered('icon')).toHaveLength(2)
  saysNot(/limit for this minute/)
  await tap('Pick an icon with AI')
  expect(wondered('icon').at(-1)).toEqual({ name: 'Simba', automatic: false })
  says('The AI limit for this minute is reached. Try again in a minute.')
  small = { icon: 'paw' }
  await type('Find or type something new', 'Bruno')
  await pause()
  await tap('Use Bruno')
  await tap('Save')
  expect(sent.at(-1)).toMatchObject({ path: '/entries', body: { newCategory: { name: 'Bruno', icon: 'paw' } } })
})

test('without permission to suggest by itself, AI waits for a tap', async () => {
  withAI()
  small = { icon: 'paw', items: noticed }
  await start()
  saysNot('AI noticed')
  await tap('Add an entry')
  await tap('9')
  await tap('What was it for?')
  await type('Find or type something new', 'Bruno')
  await pause(2500)
  expect(wondered('icon')).toEqual([])
  await tap('Pick an icon with AI')
  expect(wondered('icon')).toEqual([{ name: 'Bruno', automatic: false }])
  says('Icon picked by AI')
  await open('/reports')
  await pause(2500)
  expect(wondered('insights').every(({ ask }) => !ask)).toBe(true)
  await tap('Find insights')
  expect(wondered('insights').at(-1)).toMatchObject({ from: '2026-12-01', ask: true })
  says('Keep an eye on')
})

const noticed: InsightData[] = [
  { kind: 'watch', possible: false, text: ['Lunch took ', { money: 12000 }, '.'], figures: [] },
  {
    ...{ kind: 'idea', possible: true, text: ['Four fewer lunches keep ', { money: 48000 }, '.'] },
    figures: [{ name: 'Four fewer lunches', value: 48000, how: [{ money: 12000 }, ' × 4'] }],
  },
  { kind: 'good', possible: false, text: ['You are within your limit.'], figures: [] },
]

test('Home and Reports show what AI noticed by themselves, and again after a change', async () => {
  withAI()
  info.settings.automatic = true
  small = { items: noticed }
  await start()
  says('AI noticed')
  says(/Lunch took ₹120\./)
  // Home has the first two, without the figures behind them.
  saysNot('You are within your limit.')
  saysNot(/₹120 × 4 = ₹480/)
  expect(wondered('insights')).toEqual([{ from: '2026-12-01', to: '2026-12-' + clock().slice(8, 10), ask: false }])
  await tap('All insights')
  expect(screen).toHavePathname('/reports')
  says('Keep an eye on')
  says('You are within your limit.')
  says(/₹120 × 4 = ₹480/)
  says(/^Written by AI/)
  // The server looks again after a change, or says what it had and since when.
  small = { items: noticed, revision: 1 }
  const before = wondered('insights').length
  await tap('Add an entry')
  await tap('Describe entries')
  await type('Description', '80 auto today')
  await tap('Review')
  await tap('Save entry')
  await pause(2500)
  expect(wondered('insights').length).toBeGreaterThan(before)
  says('Your entries changed after this.')
  says(/Lunch took ₹120\./)
  small = { items: noticed }
  await tap('Look again')
  expect(wondered('insights').at(-1)).toMatchObject({ ask: true })
  saysNot('Your entries changed after this.')
})

test('a limit on insights is said in words, and keeps what is there', async () => {
  withAI()
  small = { items: null, problem: 'day' }
  await start('/reports')
  await tap('Find insights')
  says('Today’s AI limit is reached. Try again tomorrow.')
  small = { items: null, problem: 'few' }
  await tap('Try again')
  says('There are too few entries in this period to say anything useful.')
})

test('a description fills in the form without AI, and saves an ordinary change', async () => {
  await start()
  await tap('Add an entry')
  await tap('Describe entries')
  await type('Description', '80 auto today')
  await tap('Review')
  says('Check these entries')
  await tap('Save entry')
  expect(sent).toMatchObject([
    {
      path: '/entries/batch',
      body: { entries: [{ type: 'expense', amount: 8000, cat: suggestCategory('auto', ledger)?.cat }] },
    },
  ])
  await tap('Undo')
  expect(sent.at(-1)!.path).toMatch(/^\/operations\/.+\/undo$/)
})

test('a goal is on the plan, and money is put aside for it', async () => {
  await start('/plan')
  await tap(/^Laptop/)
  await tap(/^Put aside/)
  expect(sent).toMatchObject([{ path: '/goals/laptop', method: 'PATCH' }])
  expect(ledger.goals![0].saved).toBeGreaterThan(1500000)
})

test('nobody can ask anything without signing in', async () => {
  await open('/ask')
  says('Welcome back')
  expect(screen.queryAllByLabelText('Ask a question')).toHaveLength(0)
  expect(sent).toEqual([])
})

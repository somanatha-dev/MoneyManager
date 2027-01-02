import './setup'
import { screen } from 'expo-router/testing-library'
import { parts, type PartId } from '@/domain/counted.js'
import { clock, fresh } from '@/domain/model.js'
import type { OverviewData } from '@/domain/overview.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import type { LedgerData, Me } from '@/types'
import { find, open, pause, tap, type } from './phone'

// The first page of the super admin page, and the question that everybody else is asked about it.
const boss: Me = { id: 'u1', name: 'Kavya', email: 'control@example.com', phone: '', role: 'Super admin', revision: 1 }
const mira: Me = { id: 'u2', name: 'Mira Nair', email: 'mira@example.com', phone: '', role: 'Member', revision: 1 }
const today = '2026-12-27'
const person = { ...mira, on: true, tint: 'n2', verified: true, seen: '2026-12-26', devices: 2, app: '2.0.1 (21)' }
const calm: OverviewData = {
  since: '2026-12-20',
  people: { all: 12, today: 4, week: 9, month: 11, yes: 8 },
  days: [
    { day: '2026-12-25', active: 3, broke: 2, refused: 1, braked: 0, failed: 0 },
    { day: today, active: 4, broke: 0, refused: 2, braked: 0, failed: 1 },
  ],
  weeks: [{ from: '2026-12-21', active: 9 }],
  parts: {
    ...(Object.fromEntries(parts.map(({ id }) => [id, 0])) as Record<PartId, number>),
    entries: 8,
    bills: null,
  },
  limits: {
    answers: { used: 34, most: 100, reached: 2 },
    help: { used: 85, most: 100, reached: 0 },
    reports: { reached: 0 },
  },
  emails: { used: 12, most: 250 },
  space: { used: 5 << 20, most: 512 << 20 },
  speed: { ms50: 90, ms200: 10 },
  look: [],
}
let data: OverviewData
let who: Me
let prefs: object
let rows: LedgerData['rows']
let sent: { path: string; body: any }[]

beforeEach(() => {
  data = calm
  who = boss
  prefs = {}
  sent = []
  rows = [
    { id: 'e1', type: 'expense', amount: 5000, cat: 'food', note: '', date: today, time: '10:00', clears: today },
  ] as any
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body: text }: RequestInit = {}) => {
    const path = address.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text as string) : null
    const answer = (value: unknown, status = 200) => ({ ok: status < 300, status, json: async () => value })
    const done = (value: unknown) => answer({ data: value, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    if (path === '/auth/sessions') {
      who = body.email === boss.email ? boss : mira
      return done({ me: who, token: 'secret-' + who.id })
    }
    if (method !== 'GET') sent.push({ path, body })
    const ledger = { ...migrateLedger(fresh(today)), enabled: false, rows }
    if (path.startsWith('/bootstrap'))
      return done({ me: who, preferences: prefs, ledger: who === mira ? ledger : null })
    if (path === '/me/preferences') return done((prefs = { ...prefs, ...body }))
    if (path === '/admin/people') return done({ people: [person] })
    if (path === '/admin/overview') return done(data)
    return answer({ error: { code: 'NOT_FOUND', message: 'Not here.' } }, 404)
  }) as any
})
afterEach(() => account.signOut())

const shown = (text: string | RegExp) => screen.queryAllByText(text).length > 0
const labelled = (label: string | RegExp) => screen.queryAllByLabelText(label).length > 0
async function signIn({ email }: Me) {
  await open('/')
  await type('Email', email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(3000)
}

test('it opens on totals, and never says how few people used something', async () => {
  await signIn(boss)
  expect(screen).toHavePathname('/control')
  for (const text of ['Overview', 'Everything works', '9 people in the last 7 days']) expect(shown(text)).toBe(true)
  expect(shown('Needs a look')).toBe(false)
  expect(labelled('Entries, 8 people')).toBe(true)
  expect(labelled('Bills, Under 5')).toBe(true)
  expect(labelled('Goals, Nobody')).toBe(true)
  expect(labelled(/^AI answers, 34 of 100 today, An account’s limit was reached twice/)).toBe(true)
  expect(labelled('Emails, 12 of 250 in 24 hours')).toBe(true)
  // One day of the chart, and days before anybody counted have no number.
  await tap('Friday 25 December, 3 people')
  expect(shown('3 people, Friday 25 December')).toBe(true)
  expect(labelled(/^Tuesday 1 December, not counted yet/)).toBe(true)
  await tap('Half a year')
  expect(shown('9 people in the last 7 days')).toBe(true)
  expect(labelled('This week, 9 people')).toBe(true)
  expect(labelled(/^Friday 25 December/)).toBe(false)
  expect(shown(/₹|Mira/)).toBe(false)
})

test('what needs a look leads to where something can be done', async () => {
  data = {
    ...calm,
    look: [
      { id: 'review', person: 'u2', name: 'Mira Nair' },
      { id: 'reports', count: 2 },
      // From a newer server, without words in this app.
      { id: 'something-new' },
    ],
  }
  await signIn(boss)
  expect(shown('2 things need a look')).toBe(true)
  await tap(/^Mira asks for a review/)
  // Her sheet says when she was last here, and nothing about what she did.
  expect(shown('Used the app yesterday')).toBe(true)
  expect(shown('Signed in on 2 devices, version 2.0.1')).toBe(true)
  await tap('Close')
  await pause(1000)
  // Each time the page is opened it asks again.
  await tap('People')
  data = { ...data, look: data.look.slice(1) }
  await tap('Overview')
  expect(labelled(/^Mira asks for a review/)).toBe(false)
  await tap(/^2 new error reports/)
  expect(screen).toHavePathname('/control/health')
  expect(shown('In 4 weeks: 2 reports')).toBe(true)
  expect(shown('Half of all answers within 0.05 s, 95 of 100 within 0.2 s')).toBe(true)
  await tap('Friday 25 December, 2 reports')
  expect(shown('Friday 25 December: 2 reports')).toBe(true)
})

test('on the first day there is not much yet, and the page says so', async () => {
  const [, last] = calm.days
  data = {
    ...calm,
    since: today,
    people: { all: 1, today: 1, week: 1, month: 1, yes: 1 },
    parts: null,
    days: [{ ...last!, active: 1 }],
    speed: {},
  }
  await signIn(boss)
  expect(shown('1 person in the last 7 days')).toBe(true)
  expect(shown('Counted since today.')).toBe(true)
  expect(shown(/^Everybody is asked once whether this may be counted. Once 5 .* So far one person has/)).toBe(true)
  expect(labelled(/^Entries,/)).toBe(false)
  // A chart without anything in it only looks broken.
  await tap('Health')
  expect(shown('In 4 weeks: nothing')).toBe(true)
  expect(labelled('Error reports for each day')).toBe(false)
})

test('everybody is asked once whether it may be counted what they use', async () => {
  await signIn(mira)
  expect(shown('May we count what you use?')).toBe(true)
  await tap('Read more')
  expect(shown('What is counted')).toBe(true)
  const text = screen.getByText(/^Nothing, until you say yes/).props.children
  for (const part of parts) expect(text).toContain(part.text)
  expect(find('Count what I use').props.accessibilityState.checked).toBe(false)
  await tap('Close')
  await pause(1000)
  await tap('Yes')
  expect(sent.at(-1)).toEqual({ path: '/me/preferences', body: { counted: true } })
  expect(shown('May we count what you use?')).toBe(false)
  // And taken back where it is explained.
  await open('/profile')
  await tap(/^Your privacy/)
  await tap('Count what I use')
  expect(sent.at(-1)).toEqual({ path: '/me/preferences', body: { counted: false } })
})

test('a no is an answer too, and somebody who has only just begun is not asked', async () => {
  await signIn(mira)
  await tap('No, thanks')
  expect(sent.at(-1)).toEqual({ path: '/me/preferences', body: { counted: false } })
  expect(shown('May we count what you use?')).toBe(false)
  account.signOut()
  await pause()
  prefs = {}
  rows = []
  await signIn(mira)
  expect(shown('May we count what you use?')).toBe(false)
})

import './setup'
import { screen, testRouter, waitFor, within } from 'expo-router/testing-library'
import { clock } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import { book } from './fixtures/ledger.js'
import { find, kept, open, pause, tap, tapTwice, type } from './phone'

// This phone is dark itself.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => 'dark' }))

// Draws every screen with the phone's own components. Text outside <Text> or a missing native part,
// which a browser would forgive, fails here. Someone with two months of entries is signed in, who also
// looks after the accounts, as before version 3. The server agrees with everything they do.
const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Super admin', revision: 1 }
const person = { ...me, id: 'u2', name: 'Ravi Nair', role: 'Member', on: true, tint: 'a' }
beforeEach(async () => {
  let revision = 1
  globalThis.fetch = jest.fn(async (url: string, { method }: RequestInit) => {
    const path = url.replace('https://money.test/api/v1', '')
    if (path === '/assistant')
      return { ok: false, status: 404, json: async () => ({ error: { message: 'Not here.' } }) }
    const [first] = account.get().waiting
    const data = path.startsWith('/bootstrap?since=l')
      ? { me, preferences: {} }
      : path.startsWith('/bootstrap')
        ? { me, preferences: {}, ledger: migrateLedger({ ...book(), enabled: false }) }
        : path === '/auth/sessions'
          ? { me, token: 'secret' }
          : path === '/admin/people'
            ? { people: [person] }
            : method === 'GET' || !first
              ? {}
              : { changes: first.news.changes, revision: revision++ }
    return {
      ok: true,
      status: 200,
      json: async () => ({ data, meta: { asOf: clock(), revision, mark: 'l.' + revision } }),
    }
  }) as any
  await account.signIn(me.email, 'right')
  await account.sync(true)
})
afterEach(() => account.signOut())
const saved = () => account.get().db!

test.each([
  ['/', '₹800'],
  ['/activity', 'Activity'],
  ['/plan', 'Plan'],
  ['/plan/bills', 'Bills'],
  ['/reports', 'Reports'],
  ['/profile', 'Asha Rao'],
  ['/people', 'Ravi Nair'],
])('%s opens', async (path, text) => {
  await open(path)
  expect(screen).toHavePathname(path)
  expect(screen.getAllByText(text).length).toBeGreaterThan(0)
})

test.each([
  ['/', ['Add an entry', 'Bill', 'Back', 'Close']],
  ['/', ['Add an entry', 'Other', 'Close']],
  ['/', ['December, change month', 'Close']],
  ['/', ['How it works', 'Got it']],
  ['/', ['Cash balance, ₹20,000', 'Close']],
  ['/', ['You owe Aarav, ₹1,000', 'Close']],
  ['/', ['Change this page', 'Close']],
  ['/activity', ['Search', 'Close']],
  ['/activity', ['Filters', 'Close']],
  ['/activity', ['Ice cream, 9:15 pm, Unnecessary, ₹150', 'Close']],
  ['/activity', ['Tuesday 22 December, ₹0, to check', 'Check this day', 'Close']],
  ['/plan', ['Salary', 'Close']],
  ['/plan', ['Record a loan', 'Close']],
  ['/plan/bills', ['Edit', 'Close']],
  ['/plan/bills', ['Add a bill', 'Close']],
  ['/plan/bills', ['History', 'Close']],
  ['/plan/bills', ['Mark as paid, Home Wi-Fi', 'Close']],
  ['/reports', ['Every day as a list', 'Close']],
  ['/reports', ['Rent, ₹8,000', 'Close']],
  ['/reports', ['See every step', 'Close']],
  ['/profile', ['Edit', 'Close']],
  ['/people', ['Create account', 'Close']],
])('%s: %j opens and closes', async (path, labels) => {
  await open(path)
  // Pressing something that did not open fails here.
  for (const label of labels) await tap(label)
  expect(screen.queryAllByLabelText('Close')).toHaveLength(0)
})

test('an expense can be typed in and saved', async () => {
  await open('/')
  await tap('Add an entry')
  await tap('4')
  await tap('5')
  await tap('Dining')
  await tap('Save')
  expect(saved().rows.some((row) => row.amount === 4500 && row.cat === 'food')).toBe(true)
})

test('the back button of the phone leaves Bills for Plan', async () => {
  await open('/plan')
  await testRouter.push('/plan/bills')
  await testRouter.back()
  await waitFor(() => expect(screen).toHavePathname('/plan'))
})

test('a bill can be skipped, paused and resumed', async () => {
  // Resuming starts a new schedule and ends the old one.
  const wifi = () => saved().bills.findLast((bill) => bill.name === 'Home Wi-Fi')!
  await open('/plan/bills')
  await tap('Skip once')
  expect(Object.values(wifi().changes)).toContainEqual(expect.objectContaining({ skip: true }))
  await tap('Undo')
  await tap('Pause')
  expect(wifi().status).toBe('paused')
  await tap('Resume Home Wi-Fi')
  await tap(/^Resume/)
  expect(wifi().status).toBe('active')
})

test('bills are in months with what each comes to, and a date says its month', async () => {
  await open('/plan/bills')
  const says = (text: string | RegExp) => screen.queryAllByText(text).length
  expect([says('December'), says('January 2027'), says('DEC') > 0, says('JAN') > 0]).toEqual([1, 1, true, true])
  // A screen reader hears the day at the end of the row.
  expect(screen.queryAllByLabelText(/^Home Wi-Fi, .*, Tuesday 29 December$/)).toHaveLength(1)
})

test('an amount has its commas while it is typed, and the cursor stays where it was', async () => {
  await open('/plan/bills')
  await tap('Mark as paid, Home Wi-Fi')
  const field = () => screen.getByLabelText('Amount paid').props
  await type('Amount paid', '1234567')
  expect([field().value, field().selection]).toEqual(['12,34,567', undefined])
  // A 9 behind the 2
  await type('Amount paid', '129,34,567')
  expect([field().value, field().selection]).toEqual(['1,29,34,567', { start: 4, end: 4 }])
  await tap('Mark ₹1,29,34,567 as paid')
  expect(saved().rows.some((row) => row.amount === 1293456700 && row.bill)).toBe(true)
})

test('a new category can be typed for an expense', async () => {
  await open('/')
  await tap('Add an entry')
  await tap('9')
  await tap('What was it for?')
  await type('Find or type something new', 'toys')
  await pause()
  await tap('Use Toys')
  await tap('Save')
  const { cats, rows } = saved()
  const toys = cats.find((cat) => cat.name === 'Toys')!
  expect(toys.icon).toBeTruthy()
  expect(rows.some((row) => row.amount === 900 && row.cat === toys.id)).toBe(true)
})

test('the ten categories used last are one tap away, and none moves while the form is open', async () => {
  const db = saved()
  const names = ['Toys', 'Books', 'Pets', 'Garden', 'Gifts', 'Tools']
  const cats = names.map((name, i) => ({ id: 'own' + i, name, level: 1 }))
  const rows = cats.map(({ id }) => ({ ...db.rows[0]!, id: 'r' + id, cat: id, type: 'expense', bill: undefined }))
  account.update({ db: { ...db, cats: [...db.cats, ...cats], rows: [...db.rows, ...rows] } } as any)
  await open('/')
  await tap('Add an entry')
  const places = () =>
    within(find('Categories you used last'))
      .getAllByRole('button')
      .map((item) => item.props.accessibilityLabel)
  const before = places()
  expect(before).toHaveLength(10)
  const last = before[9]
  await tap('4')
  await tap(last)
  await tap('Save and next')
  expect(places()).toEqual(before)
  await tap('Close')
  await tap('Add an entry')
  expect(places()).toEqual([last, ...before.slice(0, 9)])
})

test('the app is light until somebody chooses something else, also on a dark phone', async () => {
  await open('/profile')
  expect(screen.queryAllByLabelText(/^Appearance, Light/)).toHaveLength(1)
  expect(screen.queryAllByLabelText('Dark')).not.toHaveLength(0)
  await tap(/^Appearance/)
  await tap('Same as the phone')
  await pause(2500)
  expect(kept('preferences').theme).toBe('phone')
  // Dark now, so the button offers the other one.
  expect(screen.queryAllByLabelText('Light')).not.toHaveLength(0)
})

test('two quick taps open a screen once', async () => {
  await open('/')
  await tapTwice('Your profile')
  expect(screen).toHavePathname('/profile')
  await tap('Back to Home')
  expect(screen).toHavePathname('/')
})

test('two quick taps open a sheet once', async () => {
  await open('/')
  await tapTwice('Add an entry')
  expect(screen.getAllByLabelText('Save and next')).toHaveLength(1)
  await tap('Close')
  expect(screen.queryAllByLabelText('Save and next')).toHaveLength(0)
})

test.each(['Home', 'Activity', 'Reports'])('the Plan tab opens Plan, not Bills, after %s', async (other) => {
  await open('/plan')
  await tap(/^See all/)
  expect(screen).toHavePathname('/plan/bills')
  await tap(other)
  await tap('Plan')
  expect(screen).toHavePathname('/plan')
})

test('signing out asks first', async () => {
  await open('/profile')
  await tap('Sign out')
  await tap('Stay')
  expect(screen).toHavePathname('/profile')
  await tap('Sign out')
  await tap('Sign out')
  expect(screen.getAllByText('Welcome back')).toHaveLength(1)
  expect(screen.queryAllByText(/₹/)).toHaveLength(0)
})

test('hidden amounts and the chosen theme are remembered', async () => {
  await open('/profile')
  await tap('Hide ₹')
  await tap(/^(Light|Dark)$/)
  // The new colours spread over the screen first.
  await pause(2500)
  const { hidden, theme } = kept('preferences')
  expect(hidden).toBe(true)
  expect(['light', 'dark']).toContain(theme)
  expect(screen.queryAllByText(/₹\d/)).toHaveLength(0)
})

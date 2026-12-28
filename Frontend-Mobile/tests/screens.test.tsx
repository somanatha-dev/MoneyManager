import { screen, testRouter, waitFor } from 'expo-router/testing-library'
import { keep, kept, open, pause, tap, tapTwice, type } from './phone'

// Draws every screen with the phone's own components. Text outside <Text> or a missing native part,
// which a browser would forgive, fails here. The figures are the sample data.
beforeEach(() => keep('workspace', 'demo'))
const saved = () => kept('demo')

test.each([
  ['/', '₹800'],
  ['/activity', 'Activity'],
  ['/plan', 'Plan'],
  ['/plan/bills', 'Bills'],
  ['/reports', 'Reports'],
  ['/profile', 'Divya Rao'],
  ['/people', 'Arjun Mehta'],
  ['/preview', 'AI preview with sample data'],
  ['/preview/ask', 'Ask'],
  ['/preview/plan', 'Plan'],
  ['/preview/plan/bills', 'Bills'],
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
  ['/preview', ['AI preview settings', 'Close']],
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
  expect(saved().rows.some((row: { amount: number; cat: string }) => row.amount === 4500 && row.cat === 'food')).toBe(
    true
  )
})

test('the back button of the phone leaves Bills for Plan', async () => {
  await open('/plan')
  await testRouter.push('/plan/bills')
  await testRouter.back()
  await waitFor(() => expect(screen).toHavePathname('/plan'))
})

test('a bill can be skipped, paused and resumed', async () => {
  // Resuming starts a new schedule and ends the old one.
  const wifi = () => saved().bills.findLast((bill: { name: string }) => bill.name === 'Home Wi-Fi')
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
  const toys = cats.find((cat: { name: string }) => cat.name === 'Toys')
  expect(toys.icon).toBeTruthy()
  expect(rows.some((row: { amount: number; cat: string }) => row.amount === 900 && row.cat === toys.id)).toBe(true)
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
  await tap('Look around with sample data')
  expect(screen.queryAllByText('Welcome back')).toHaveLength(0)
  expect(screen).toHavePathname('/')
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

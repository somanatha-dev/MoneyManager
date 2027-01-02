import * as Notifications from 'expo-notifications'
import { clearReminders, momentInIndia, nights, nightsToAsk, planReminders } from '@/lib/reminders'

/** What the phone has planned already, and what was taken back. */
let mockThere: string[] = []
let mockCancelled: string[] = []
jest.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: jest.fn(async () => mockThere.map((identifier) => ({ identifier }))),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => void mockCancelled.push(id)),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
const schedule = jest.mocked(Notifications.scheduleNotificationAsync)
const look = jest.mocked(Notifications.getAllScheduledNotificationsAsync)
const planned = () => schedule.mock.calls.map(([request]) => request.identifier)

beforeEach(() => {
  jest.clearAllMocks()
  mockThere = []
  mockCancelled = []
  // 9:30 pm in India on 27 December
  jest.useFakeTimers({
    now: new Date('2026-12-27T16:00:00Z'),
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  })
})
afterEach(() => jest.useRealTimers())

test('the time is always the time in India', () => {
  expect(momentInIndia('2026-12-27', '22:30').toISOString()).toBe('2026-12-27T17:00:00.000Z')
})

test('nights already checked are left out', () => {
  const days = nightsToAsk('2026-12-27', { '2026-12-27': true, '2026-12-30': true })
  expect(days).toHaveLength(nights - 2)
  expect(days[0]).toBe('2026-12-28')
  expect(days).not.toContain('2026-12-30')
})

test('a time that has passed today is not planned', async () => {
  await planReminders('asha', ['2026-12-27', '2026-12-28'], '21:00')
  expect(planned()).toEqual(['nightly-asha-2026-12-28'])
})

test('a new plan replaces the old one, and turning it off clears it', async () => {
  // One of them is from before there could be several accounts.
  mockThere = ['nightly-asha-2026-12-26', 'nightly-2026-12-27']
  await planReminders('asha', ['2026-12-27'], '22:30')
  expect(mockCancelled).toEqual(mockThere)
  expect(planned()).toEqual(['nightly-asha-2026-12-27'])
  mockThere = ['nightly-asha-2026-12-27']
  mockCancelled = []
  await clearReminders('asha')
  expect(mockCancelled).toEqual(['nightly-asha-2026-12-27'])
  expect(schedule).toHaveBeenCalledTimes(1)
})

test('the plans of several accounts stay apart, and each says whose it is', async () => {
  mockThere = ['nightly-ravi-2026-12-27', 'something-else']
  await planReminders('asha', ['2026-12-27'], '22:30', 'Asha')
  await clearReminders('asha')
  expect(mockCancelled).toEqual([])
  expect(schedule.mock.calls[0][0].content.title).toBe('Asha: is anything missing from today?')
})

test('one failure does not stop the next plan', async () => {
  look.mockRejectedValueOnce(new Error('busy'))
  await planReminders('asha', ['2026-12-28'], '22:30')
  expect(planned()).toEqual([])
  await planReminders('asha', ['2026-12-29'], '22:30')
  expect(planned()).toEqual(['nightly-asha-2026-12-29'])
})

import * as Notifications from 'expo-notifications'
import { clearReminders, momentInIndia, nights, nightsToAsk, planReminders } from '@/lib/reminders'

jest.mock('expo-notifications', () => ({
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
const schedule = jest.mocked(Notifications.scheduleNotificationAsync)
const cancel = jest.mocked(Notifications.cancelAllScheduledNotificationsAsync)
const planned = () => schedule.mock.calls.map(([request]) => request.identifier)

beforeEach(() => {
  jest.clearAllMocks()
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
  await planReminders(['2026-12-27', '2026-12-28'], '21:00')
  expect(planned()).toEqual(['nightly-2026-12-28'])
})

test('a new plan replaces the old one, and turning it off clears it', async () => {
  await planReminders(['2026-12-27'], '22:30')
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(planned()).toEqual(['nightly-2026-12-27'])
  await clearReminders()
  expect(cancel).toHaveBeenCalledTimes(2)
  expect(schedule).toHaveBeenCalledTimes(1)
})

test('one failure does not stop the next plan', async () => {
  cancel.mockRejectedValueOnce(new Error('busy'))
  await planReminders(['2026-12-28'], '22:30')
  expect(planned()).toEqual([])
  await planReminders(['2026-12-29'], '22:30')
  expect(planned()).toEqual(['nightly-2026-12-29'])
})

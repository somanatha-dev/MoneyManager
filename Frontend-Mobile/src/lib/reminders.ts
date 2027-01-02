import { Platform } from 'react-native'
import { shift } from '@/domain/model.js'

// Notifications that reach you when the app is closed. The phone itself sends them: nothing goes
// through a server. The library is only loaded once someone turns them on.
export const canRemind = Platform.OS !== 'web'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const load = async () => require('expo-notifications') as typeof import('expo-notifications')
const channelId = 'nightly'
/** Each account has its own plan. Before there could be several, the name was only the day. */
const idOf = (who: string, day: string) => `nightly-${who}-${day}`
const isOf = (who: string, id: string) => id.startsWith(`nightly-${who}-`) || /^nightly-\d{4}-\d\d-\d\d$/.test(id)
/** How many nights ahead are planned. Each time the app opens, the plan starts again. */
export const nights = 14

/** Asks for permission. The answer is false when the phone will not show them. */
export async function allowReminders() {
  const library = await load()
  // Android only asks once there is a channel to show them in.
  if (Platform.OS === 'android')
    await library.setNotificationChannelAsync(channelId, {
      name: 'Nightly review',
      importance: library.AndroidImportance.DEFAULT,
    })
  if ((await library.getPermissionsAsync()).granted) return true
  return (await library.requestPermissionsAsync()).granted
}

/** The moment it is `time` in India on a given day, wherever the phone is. */
export const momentInIndia = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`)

/** The nights to ask about, without the ones already checked. */
export const nightsToAsk = (today: string, reviewed: Record<string, boolean>) =>
  Array.from({ length: nights }, (_, i): string => shift(today, i)).filter((day) => !reviewed[day])

// One change at a time, so an old plan can never overwrite a newer one.
let queue = Promise.resolve()
const next = (work: () => Promise<void>) => {
  queue = queue.then(work).catch(() => {})
  return queue
}

type Library = Awaited<ReturnType<typeof load>>
async function cancel(library: Library, who: string) {
  for (const { identifier } of await library.getAllScheduledNotificationsAsync())
    if (isOf(who, identifier)) await library.cancelScheduledNotificationAsync(identifier)
}
export const clearReminders = (who: string) => next(async () => cancel(await load(), who))

/** `name` is there when the phone has several accounts, and says which of them it is about. */
export const planReminders = (who: string, days: string[], time: string, name = '') =>
  next(async () => {
    const library = await load()
    await cancel(library, who)
    for (const day of days) {
      const date = momentInIndia(day, time)
      if (date.getTime() <= Date.now()) continue
      await library.scheduleNotificationAsync({
        identifier: idOf(who, day),
        content: {
          title: (name ? name + ': is' : 'Is') + ' anything missing from today?',
          body: 'Add it now, or mark the day as done.',
        },
        trigger: { type: library.SchedulableTriggerInputTypes.DATE, date, channelId },
      })
    }
  })

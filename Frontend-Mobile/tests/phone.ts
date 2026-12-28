import './setup'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

// A finger on the whole app, drawn with the phone's own components.

// Every test starts a minute later, so none looks like the second half of a double tap in the one before.
let now = Date.parse('2026-12-27T16:00:00Z')
// The first screen also loads the whole app.
jest.setTimeout(120_000)

beforeEach(() => {
  now += 60_000
  jest.useFakeTimers({ now })
  localStorage.clear()
})
afterEach(() => jest.useRealTimers())

/** Opens the app at an address. */
export const open = async (initialUrl: string) => {
  await renderRouter('./src/app', { initialUrl })
  await act(async () => jest.advanceTimersByTime(2500))
}
type Target = ReturnType<typeof screen.getByLabelText>
export const find = (label: string | RegExp) => screen.getAllByLabelText(label).at(-1)!
/** A finger on something. A button is a part of the phone itself, so it reports the press. */
async function press(target: Target) {
  if (target.props.accessibilityState?.disabled) throw new Error('This cannot be pressed now')
  if (!target.props.onButtonPress) return fireEvent.press(target)
  const nativeEvent = { x: 5, y: 5, absoluteX: 50, absoluteY: 300, pointerInside: true, numberOfPointers: 1 }
  await fireEvent(target, 'buttonPress', { nativeEvent })
}
export const pause = (time = 800) => act(async () => jest.advanceTimersByTime(time))
export const tap = async (label: string | RegExp) => {
  await press(find(label))
  await pause()
}
export const tapTwice = async (label: string) => {
  const target = find(label)
  await press(target)
  await press(target)
  await pause()
}
export const type = async (label: string, text: string) => {
  await fireEvent.changeText(find(label), text)
}
/** Something this phone has stored. */
export const kept = (name: string) => JSON.parse(localStorage.getItem('moneymanager:salary:1:' + name) || 'null')
export const keep = (name: string, value: unknown) =>
  localStorage.setItem('moneymanager:salary:1:' + name, JSON.stringify(value))

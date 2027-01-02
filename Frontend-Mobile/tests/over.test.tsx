import './setup'
import { act, render, screen } from '@testing-library/react-native'
import { Enter } from '@/components/Enter'
import { Over, useHeld } from '@/components/Over'
import { Text } from '@/components/Text'
import { coverFor } from '@/lib/covered'
import { enter } from '@/theme/motion'

// What comes and goes over the pages. Both are ordinary views, because Android once stopped over the other way.
const Words = ({ say }: { say: string }) => <Text>{useHeld(say)}</Text>

beforeEach(() => jest.useFakeTimers({ now: Date.parse('2026-12-27T16:00:00Z') }))
afterEach(() => jest.useRealTimers())
const wait = (time: number) => act(async () => jest.advanceTimersByTime(time))

test('what goes stays for a moment with its last words, and lets no finger and no reader in', async () => {
  const over = (say: string, on = true) => <Over style={{}}>{on && <Words say={say} />}</Over>
  await render(over('One'))
  await screen.rerender(over('Two'))
  expect(screen.getByText('Two')).toBeTruthy()
  await screen.rerender(over('Three', false))
  const leaving = screen.getByText('Two', { includeHiddenElements: true })
  expect(leaving).toBeTruthy()
  expect(screen.queryByText('Two')).toBeNull()
  await wait(250)
  expect(screen.queryByText('Two', { includeHiddenElements: true })).toBeNull()
  // Back again before it was gone.
  await screen.rerender(over('Four'))
  await screen.rerender(over('Four', false))
  await wait(100)
  await screen.rerender(over('Five'))
  await wait(400)
  expect(screen.getByText('Five')).toBeTruthy()
})

test('a card has its own look at once, and no movement while everything is covered', async () => {
  const moves = jest.spyOn(enter, 'rise')
  const look = () => screen.getByTestId('card').props.style
  await render(<Enter testID="card" index={2} style={{ padding: 4 }} />)
  expect(look()).toEqual(expect.arrayContaining([{ padding: 4 }]))
  expect(moves).toHaveBeenCalledWith(2)
  moves.mockClear()
  coverFor(600)
  await render(<Enter testID="card" style={{ padding: 4 }} />)
  expect(JSON.stringify(look())).toContain('"padding":4')
  // It does not begin to move later either.
  await wait(700)
  await screen.rerender(<Enter testID="card" style={{ padding: 4 }} />)
  expect(moves).not.toHaveBeenCalled()
  await render(<Enter testID="card" />)
  expect(moves).toHaveBeenCalledTimes(1)
  moves.mockRestore()
})

import './setup'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { screen as app } from 'expo-router/testing-library'
import { request } from '@/lib/api'
import { Crash } from '@/shell/Crash'
import { account } from '@/state/account'
import { open } from './phone'

// What only happens to people who use the finished app.

const answers = (status: number, body: string) =>
  jest.fn(async (..._: any[]) => ({ ok: status < 300, status, json: async () => JSON.parse(body) }))

test('a host that answers instead of the server loses nothing', async () => {
  const fetch = answers(502, '<html>Bad gateway</html>')
  globalThis.fetch = fetch as any
  // Status 0 means that nobody has decided anything, so a change keeps waiting.
  await expect(request('/entries')).rejects.toMatchObject({
    status: 0,
    message: expect.stringMatching(/not answering/),
  })
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'omit' })
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed')
  }) as any
  await expect(request('/entries')).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/internet/) })
})

test('an address that leads nowhere opens Home', async () => {
  globalThis.fetch = answers(503, '{}') as any
  await open('/something/old')
  expect(app).toHavePathname('/')
  expect(app.getByText('Welcome back')).toBeTruthy()
})

test('after a crash, trying again a second time also brings a new copy', async () => {
  const fresh = jest.spyOn(account, 'startAgain').mockImplementation(() => {})
  const retry = jest.fn(async () => {})
  await render(<Crash error={new Error('secret detail')} retry={retry} />)
  expect(screen.queryByText(/secret/)).toBeNull()
  await fireEvent.press(screen.getByLabelText('Try again'))
  expect([retry.mock.calls.length, fresh.mock.calls.length]).toEqual([1, 0])
  await fireEvent.press(screen.getByLabelText('Try again'))
  expect([retry.mock.calls.length, fresh.mock.calls.length]).toEqual([2, 1])
  fresh.mockRestore()
})

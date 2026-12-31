import './setup'
import { screen } from 'expo-router/testing-library'
import * as Sharing from 'expo-sharing'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { clearBackups } from '@/lib/backup'
import { account } from '@/state/account'
import { open, pause, tap, type } from './phone'

// A report as a file, from the phone's side. What is in it is tested on the server.
const mockFiles = new Map<string, Uint8Array | string>()
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }))
jest.mock('expo-file-system', () => {
  class File {
    uri: string
    name: string
    constructor(...parts: string[]) {
      this.uri = parts.join('/')
      this.name = this.uri.split('/').at(-1)!
    }
    create = () => void mockFiles.set(this.uri, '')
    write = async (content: Uint8Array) => void mockFiles.set(this.uri, content)
    delete = () => void mockFiles.delete(this.uri)
  }
  return {
    File,
    Paths: { cache: Object.assign('cache', { list: () => [...mockFiles.keys()].map((uri) => new File(uri)) }) },
  }
})
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }))

const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
let sent: { path: string; method: string; body: any }[]
let state: any
let refuse: Record<string, { status: number; code: string; message: string }>
beforeEach(() => {
  sent = []
  refuse = {}
  state = { left: 2, most: 2, next: '2026-12-28', again: [] }
  mockFiles.clear()
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (method !== 'GET') sent.push({ path, method, body: body && JSON.parse(body) })
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => reply({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    const problem = method !== 'GET' && refuse[path]
    if (problem) return reply({ error: problem }, problem.status)
    if (path === '/auth/sessions') return done({ me, token: 'secret' })
    if (path === '/exports' && method === 'GET') return done(state)
    if (path === '/exports') {
      const { from, to, format } = JSON.parse(body)
      state = { ...state, left: 1, again: [{ from, to }] }
      const ending = format === 'pdf' ? 'pdf' : 'xlsx'
      return done({
        name: `moneymanager-${from}-to-${to}.${ending}`,
        type: 'application/' + ending,
        file: 'JVBERg==',
        ...state,
      })
    }
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    if (path === '/auth/confirm') return done({ ok: true })
    return reply({ error: { code: 'NO', message: 'Not here.' } }, 404)
  }) as any
})
afterEach(() => account.signOut())

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const wishes = () => sent.filter(({ path }) => path === '/exports').map(({ body }) => body)
async function begin() {
  await open('/profile')
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
  await tap(/^Export/)
}

test('a report goes to the share sheet of the phone, and does not stay here', async () => {
  await begin()
  says('2 of 2 left this week.')
  says('1 Dec 2026 to 27 Dec 2026')
  await tap('Every entry too')
  await tap('Make the file')
  await pause()
  expect(wishes()).toEqual([{ from: '2026-12-01', to: '2026-12-27', format: 'pdf', entries: true }])
  const uri = 'cache/moneymanager-2026-12-01-to-2026-12-27.pdf'
  expect([...mockFiles]).toEqual([[uri, Uint8Array.from([0x25, 0x50, 0x44, 0x46])]])
  expect(Sharing.shareAsync).toHaveBeenCalledWith(uri, expect.objectContaining({ UTI: 'com.adobe.pdf' }))
  says('You had this report in the last day. It does not count again.')
  await tap('Excel')
  await tap('Make the file')
  await pause()
  // Excel has every entry anyway, and the file before it is gone.
  expect(wishes()[1]).toMatchObject({ format: 'excel', entries: false })
  expect([...mockFiles.keys()]).toEqual([uri.replace('.pdf', '.xlsx')])
  await tap('Last month')
  says('1 of 2 left this week.')
  clearBackups()
  expect(mockFiles.size).toBe(0)
})

test('when none are left it says until when, and asks for nothing', async () => {
  state = { ...state, left: 0 }
  await begin()
  says(/^None left this week\. There are new ones from Monday,? 28 December on\.$/)
  await expect(tap('Make the file')).rejects.toThrow('This cannot be pressed now')
  expect(wishes()).toEqual([])
})

test('the password is asked for once more, and a refusal is said in words', async () => {
  await begin()
  refuse['/exports'] = { status: 403, code: 'REAUTH', message: 'Confirm your password to make this file.' }
  await tap('Make the file')
  says('Confirm it’s you')
  await type('Password', 'right')
  refuse['/exports'] = { status: 503, code: 'BUSY', message: 'Many reports are being made right now.' }
  await tap('Continue')
  await pause()
  expect(wishes()).toHaveLength(2)
  says('Many reports are being made right now.')
  expect(mockFiles.size).toBe(0)
})

import { getDocumentAsync } from 'expo-document-picker'
import { backupText, chooseBackup, readBackup } from '@/lib/backup'
import { book } from './fixtures/ledger.js'

const mockFiles = new Map<string, string>()
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }))
jest.mock('expo-file-system', () => ({
  Paths: {},
  File: class {
    uri: string
    constructor(uri: string) {
      this.uri = uri
    }
    text = async () => mockFiles.get(this.uri)
    delete = () => void mockFiles.delete(this.uri)
  },
}))
const picks = (uri: string, size: number) =>
  jest.mocked(getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri, size, name: 'backup.json', lastModified: 0 }],
  })

const ledger = book()

test('a backup brings back the same ledger', () => {
  const back = readBackup(backupText(ledger, '2026-12-27'))
  expect(back.rows).toEqual(ledger.rows)
  expect(back.bills).toEqual(ledger.bills)
  expect(back.opening).toBe(ledger.opening)
})

test('an older file with only the ledger still opens', () => {
  expect(readBackup(JSON.stringify(ledger)).rows).toHaveLength(ledger.rows.length)
})

test.each(['', 'hello', 'null', '[]', '{}', '{"ledger":{"rows":"none"}}'])('refuses %j', (text) => {
  expect(() => readBackup(text)).toThrow()
})

test('the copy that the phone makes of a chosen file does not stay, and the file itself does', async () => {
  const copy = 'file:///cache/DocumentPicker/one.json'
  const original = 'file:///downloads/backup.json'
  for (const uri of [copy, original]) {
    mockFiles.set(uri, 'text')
    picks(uri, 4)
    expect(await chooseBackup()).toBe('text')
  }
  expect([...mockFiles.keys()]).toEqual([original])
})

test('a file that no backup could be is not opened, and its copy goes too', async () => {
  const copy = 'file:///cache/DocumentPicker/film.json'
  mockFiles.set(copy, 'text')
  picks(copy, 41 * 1024 * 1024)
  await expect(chooseBackup()).rejects.toThrow('Too large')
  expect(mockFiles.has(copy)).toBe(false)
})

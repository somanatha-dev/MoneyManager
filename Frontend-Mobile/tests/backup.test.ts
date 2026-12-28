import { fixture } from '@/features/preview/sample.js'
import { backupText, readBackup } from '@/lib/backup'

const ledger = fixture()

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

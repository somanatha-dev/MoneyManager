const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { locate, mapIn } = require('./where')

test('a report of a phone gets the real places back', async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'money-maps-'))
  t.after(() => rmSync(folder, { recursive: true }))
  assert.throws(() => mapIn(path.join(folder, 'nowhere')), /Say where the map is/)
  assert.throws(() => mapIn(folder), /There are 0 maps/)
  mkdirSync(path.join(folder, 'android'))
  const file = path.join(folder, 'android/entry.hbc.map')
  // Its first letter comes from the third line of Reports.tsx, and the eleventh from a package.
  const map = {
    version: 3,
    sources: ['/build/Frontend-Mobile/src/features/reports/Reports.tsx', '/build/node_modules/react/b.js'],
    names: [],
    mappings: 'AAEA,UCFA',
  }
  writeFileSync(file, JSON.stringify(map))
  assert.equal(mapIn(folder), file)
  assert.equal(mapIn(file), file)
  // PowerShell puts an invisible letter in front.
  const report =
    '\uFEFFMoneyManager: Home page stopped\r\nVersion: 2.0.0 (12)\r\n  at total (app.bundle:1:0)\r\n  at app.bundle:1:10'
  assert.equal(
    await locate(report, file),
    'MoneyManager: Home page stopped\nVersion: 2.0.0 (12)\n  at total (features/reports/Reports.tsx:3)\n  at react/b.js:1'
  )
  writeFileSync(path.join(folder, 'other.map'), '{}')
  assert.throws(() => mapIn(folder), /There are 2 maps/)
})

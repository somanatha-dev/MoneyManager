const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient } = require('../db/testStore')
const { nothing, readRelease } = require('./release')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const url = 'https://example.test/app'
const good = {
  APP_LATEST: '2.1.0 (15)',
  APP_MINIMUM_BUILD: '12',
  APP_URL: url,
  APP_NOTES: ' Faster reports. ',
}

test('the settings say which app is new, and a mistake in them never locks anybody out', () => {
  assert.deepEqual(readRelease({}), { release: nothing, warning: '' })
  assert.deepEqual(readRelease({ APP_LATEST: ' ', APP_NOTES: 'x' }), { release: nothing, warning: '' })
  assert.deepEqual(readRelease(good), {
    release: {
      latest: { version: '2.1.0', build: 15 },
      minimum: { build: 12 },
      url,
      notes: 'Faster reports.',
    },
    warning: '',
  })
  assert.equal(readRelease({ ...good, APP_MINIMUM_BUILD: '15' }).release.minimum.build, 15)
  // Without a new app, or without a way to get it, nobody is asked for one.
  for (const change of [
    ...['', '2.1.0', '15', '2.1.0 (0)', '2.1.0 (x)', 'new (15)'].map((APP_LATEST) => ({ APP_LATEST })),
    ...['', 'example.test/app', 'http://example.test/app', 'javascript:alert(1)'].map((APP_URL) => ({
      APP_URL,
    })),
  ]) {
    const { release, warning } = readRelease({ ...good, ...change })
    assert.deepEqual(release, nothing, JSON.stringify(change))
    assert.match(warning, /^APP_(LATEST|URL) has to be/)
  }
  // Higher than the newest one, nobody at all could use the app.
  for (const APP_MINIMUM_BUILD of ['16', '0', '-1', '1.5', '2.1.0', 'all']) {
    const { release, warning } = readRelease({ ...good, APP_MINIMUM_BUILD })
    assert.equal(release.minimum.build, 0, APP_MINIMUM_BUILD)
    assert.equal(release.latest.build, 15)
    assert.match(warning, /^APP_MINIMUM_BUILD has to be/)
  }
})

test('an app that is too old can still save, but not sign in again', async (t) => {
  const password = 'Test-' + randomUUID()
  const email = 'asha@example.test'
  const { config, close } = await startTest({ who: { email, password } })
  t.after(close)
  const ask = (app) => createClient(config, { app })
  const enter = (client, status = 201) => client('auth/sessions', { email, password }, { status })

  await t.test('nothing is asked of anybody without settings', async () => {
    assert.deepEqual((await ask()('app')).data, nothing)
    await enter(ask())
    await enter(ask('android 1.0.0 (1)'))
  })
  // Signed in before the settings change, as version 1 is on a phone. It does not say what it is.
  const [one, two] = [ask(), ask('android 2.0.0 (11)')]
  await enter(one)
  await enter(two)
  await one('ledger', { opening: { start: '2026-12-01', opening: 0 } }, { status: 201 })
  const { release } = readRelease(good)
  config.release = release

  await t.test('whoever asks hears about the new one', async () => {
    const { data } = await ask()('app')
    assert.deepEqual(data, release)
  })
  await t.test('only signing in is refused, with words that version 1 can show', async () => {
    for (const app of [undefined, 'android 1.0.0 (2)', 'android 2.0.0 (11) update-abc']) {
      const { error } = await enter(ask(app), 400)
      assert.equal(error.code, 'UPDATE_APP')
      assert.equal(error.message, 'Install the new version of MoneyManager to sign in.')
    }
    // Expo Go, an iPhone and the website have no builds that could be compared.
    for (const app of ['android 2.0.0 (12)', 'android 2.1.0 (15)', 'android 2.0.0 (dev)', 'ios 1.0.0 (1)'])
      await enter(ask(app))
  })
  await t.test('the website is always new enough', async () => {
    const api = config.origin + '/api/v1/auth/'
    const first = await fetch(api + 'csrf')
    const { data } = await first.json()
    const headers = {
      ...{ Origin: config.origin, 'X-CSRF-Token': data.csrf, 'Content-Type': 'application/json' },
      Cookie: first.headers.get('set-cookie').split(';')[0],
    }
    const body = JSON.stringify({ email, password })
    assert.equal((await fetch(api + 'sessions', { method: 'POST', headers, body })).status, 201)
  })
  await t.test('being too old never uses up the attempts of an account', async () => {
    const old = ask()
    for (let i = 0; i < 60; i++) await enter(old, 400)
    await enter(ask('android 2.0.0 (12)'))
  })
  await t.test('what an old app saves is saved, whatever the settings say', async () => {
    const [row] = sample().rows.filter(({ type }) => type === 'expense')
    const { amount, date, time, cat, level } = row
    const entry = { type: 'expense', amount, date, time, cat, level, note: 'Kept' }
    await one.sync()
    await one('entries', entry)
    await two.sync()
    await two('entries', { ...entry, amount: amount + 100, note: 'Also kept' })
    await one.sync()
    assert.deepEqual(one.db.rows.map(({ note }) => note).sort(), ['Also kept', 'Kept'])
    await two('auth/session', undefined, { method: 'DELETE' })
  })
})

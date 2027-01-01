const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { eraseAccount } = require('../db/cleaner')
const { browserOf } = require('./devices')

const chrome =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const nobodysId = 'a'.repeat(24)

/** The cookie of the one account that is signed in here. Its name ends with the id of the account. */
const ownCookie = (jar, name) => [...jar.keys()].find((key) => key.startsWith(name + '_'))

test('a browser is named in a few words, and nothing else of what it says is kept', () => {
  for (const [agent, name] of [
    [chrome, 'Chrome on Windows'],
    [chrome.replace('Chrome', 'HeadlessChrome'), 'Chrome on Windows'],
    [chrome + ' Edg/143.0.0.0', 'Edge on Windows'],
    [chrome.replace('Windows NT 10.0; Win64; x64', 'Linux; Android 10; K'), 'Chrome on Android'],
    [
      'Mozilla/5.0 (Linux; Android 14; SM-M146B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
      'Samsung Internet on Android',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      'Safari on iPhone',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0',
      'Firefox on Mac',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64) Something/1.0', 'A browser on Linux'],
    ['<script>alert(1)</script>', ''],
    [undefined, ''],
  ])
    assert.equal(browserOf(agent), name)
})

test('your devices', async (t) => {
  const { config, owner, boss: chief, store, close } = await startTest()
  t.after(close)
  const { email, password } = owner
  const phone = (app = 'android 2.0.0 (12)') => createClient(config, { app })
  const enter = async (client, device, who = owner) =>
    (
      await client(
        'auth/sessions',
        { email: who.email, password: who.password, ...(device ? { device } : {}) },
        { status: 201 }
      )
    ).data
  const listOf = async (client) => (await client('auth/devices')).data.devices
  /** A browser with its cookies, as in life. */
  function browser(agent = chrome) {
    const jar = new Map()
    let csrf
    const ask = async (method, path, body, status = 200) => {
      const response = await fetch(config.origin + '/api/v1' + path, {
        method,
        headers: {
          'User-Agent': agent,
          Cookie: [...jar].map((pair) => pair.join('=')).join('; '),
          ...(method === 'GET' ? {} : { Origin: config.origin, 'X-CSRF-Token': csrf }),
          'Content-Type': 'application/json',
        },
        body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      })
      for (const line of response.headers.getSetCookie()) {
        const [name, value] = line.split(';')[0].split('=')
        if (value) jar.set(name, value)
        else jar.delete(name)
        if (name.startsWith('mm_device'))
          assert.match(line, /HttpOnly.*SameSite=Strict|SameSite=Strict.*HttpOnly/i)
      }
      const answer = await response.json()
      assert.equal(response.status, status, JSON.stringify(answer.error))
      return answer
    }
    return {
      jar,
      ask,
      async enter() {
        csrf = (await ask('GET', '/auth/csrf')).data.csrf
        return (await ask('POST', '/auth/sessions', { email, password }, 201)).data
      },
    }
  }
  const start = () => Promise.all([store.sessions.deleteMany({}), store.devices.deleteMany({})])

  await t.test('a browser is one device, however often somebody signs in with it', async () => {
    const laptop = browser()
    assert.deepEqual(Object.keys(await laptop.enter()), ['me'])
    const cookie = ownCookie(laptop.jar, 'mm_device')
    const first = laptop.jar.get(cookie)
    await laptop.enter()
    await laptop.enter()
    assert.equal(await store.devices.countDocuments(), 1)
    const { devices } = (await laptop.ask('GET', '/auth/devices')).data
    assert.deepEqual(
      devices.map(({ name, channel, current, app }) => [name, channel, current, app]),
      [['Chrome on Windows', 'web', true, undefined]]
    )
    // The key changes each time, so an old one that was copied leads to nothing.
    assert.notEqual(laptop.jar.get(cookie), first)
    const thief = browser()
    thief.jar.set(cookie, first)
    await thief.enter()
    assert.equal(await store.devices.countDocuments(), 2)
    await start()
  })

  await t.test('a phone says its name and version, and is known the next time', async () => {
    const one = phone()
    const { device: key } = await enter(one, { name: 'Google Pixel 8' })
    assert.equal(key.length, 43)
    const again = phone('android 2.1.0 (15) update-abc')
    const { device: next } = await enter(again, { name: 'Google Pixel 8', key })
    assert.notEqual(next, key)
    const devices = await listOf(again)
    assert.deepEqual(
      devices.map(({ name, app, current }) => [name, app, current]),
      [['Google Pixel 8', '2.1.0 (15)', true]]
    )
    // Somebody else on the same phone has a list of their own.
    const people = {
      email: 'ravi@example.test',
      name: 'Ravi',
      password: 'Test-' + randomUUID(),
    }
    const boss = phone()
    await enter(boss, undefined, chief)
    const other = phone()
    await join(boss, other, people)
    await enter(other, { name: 'Google Pixel 8', key: next }, people)
    assert.equal((await listOf(other)).length, 2, 'the first sign-in with the given password, and this one')
    assert.ok(!(await listOf(other)).some(({ id }) => devices.some((x) => x.id === id)))
    await start()
  })

  await t.test('phones with version 1 work as before, and are in the list too', async () => {
    const old = createClient(config)
    const given = await enter(old)
    // Exactly what version 1 knows.
    assert.deepEqual(Object.keys(given), ['me', 'token'])
    const [device] = await listOf(old)
    assert.deepEqual([device.name, device.channel, device.app], ['', 'native', undefined])
    await start()
  })

  await t.test('whoever was signed in before there was a list can be signed out as well', async () => {
    const [one, two] = [phone(), phone()]
    await enter(one)
    await enter(two)
    await store.sessions.updateMany({}, { $unset: { device: 1, seen: 1 } })
    await store.devices.deleteMany({})
    // Several at the same moment do not make several of each.
    const lists = await Promise.all([listOf(one), listOf(one), listOf(two), listOf(two)])
    assert.ok(lists.every((list) => list.length === 2 && list[0].current && !list[1].current))
    assert.equal(await store.devices.countDocuments(), 2)
    const [, other] = await listOf(one)
    await one('auth/devices/' + other.id, null, { method: 'DELETE' })
    await two('me', null, { status: 401 })
    assert.equal((await listOf(one)).length, 1)
    await start()
  })

  await t.test('signing out one leaves all others alone', async () => {
    const [mine, lost] = [phone(), phone()]
    const laptop = browser()
    await enter(mine, { name: 'Mine' })
    await enter(lost, { name: 'Lost' })
    await laptop.enter()
    const { devices } = (await laptop.ask('GET', '/auth/devices')).data
    assert.deepEqual(
      devices.map(({ name }) => name),
      ['Chrome on Windows', 'Lost', 'Mine']
    )
    const { id } = devices.find(({ name }) => name === 'Lost')
    await laptop.ask('DELETE', '/auth/devices/' + id)
    const { error } = await lost('bootstrap?since=', null, { status: 401 })
    assert.equal(error.code, 'AUTH_REQUIRED')
    await mine('me')
    await laptop.ask('GET', '/me')
    // It is gone, so it cannot be signed out twice. Nor can what never was one.
    for (const gone of [id, nobodysId, 'x', '%00', id.toUpperCase() + 'a'])
      await laptop.ask('DELETE', '/auth/devices/' + gone, {}, 404)
    await start()
  })

  await t.test('nobody can sign out a device of somebody else, not even the super admin', async () => {
    const boss = phone()
    await enter(boss, { name: 'Boss' }, chief)
    const details = {
      email: 'meena@example.test',
      name: 'Meena',
      password: 'Test-' + randomUUID(),
    }
    const member = phone()
    await join(boss, member, details)
    const [hers] = await listOf(member)
    const [his] = await listOf(boss)
    await boss('auth/devices/' + hers.id, null, { method: 'DELETE', status: 404 })
    await member('auth/devices/' + his.id, null, { method: 'DELETE', status: 404 })
    await member('auth/devices', null, { method: 'DELETE' })
    await boss('me')
    await member('me')
    await start()
  })

  await t.test('all others at once, also a second window of this one', async () => {
    const [mine, one, two] = [phone(), phone(), phone()]
    const { device: key } = await enter(one, { name: 'Mine' })
    await enter(mine, { name: 'Mine', key })
    await enter(two, { name: 'Other' })
    await mine('auth/devices', null, { method: 'DELETE' })
    await one('me', null, { status: 401 })
    await two('me', null, { status: 401 })
    assert.deepEqual(
      (await listOf(mine)).map(({ name, current }) => [name, current]),
      [['Mine', true]]
    )
    assert.equal(await store.devices.countDocuments(), 1)
    await start()
  })

  await t.test('the last use is written once an hour, and a new version at once', async () => {
    const one = phone()
    await enter(one, { name: 'Mine' })
    const seen = async () => (await store.sessions.findOne().lean()).seen.getTime()
    const before = await seen()
    await one('me')
    assert.equal(await seen(), before)
    const long = Date.now() - 2 * 3600_000
    await store.sessions.updateMany({}, { $set: { seen: new Date(long) } })
    await one('me')
    assert.ok((await seen()) > long + 3600_000)
    await start()
  })

  await t.test(
    'what has ended is not in the list, and a new password leaves only the device it was typed on',
    async () => {
      const [mine, old, ancient] = [phone(), phone(), phone()]
      await enter(old, { name: 'Old' })
      await store.sessions.updateMany({}, { $set: { expires: new Date(Date.now() - 1000) } })
      await enter(ancient, { name: 'Ancient' })
      await store.sessions.updateMany(
        { expires: { $gt: new Date() } },
        { $set: { created: new Date(Date.now() - 181 * 86400_000) } }
      )
      await enter(mine, { name: 'Mine' })
      assert.deepEqual(
        (await listOf(mine)).map(({ name }) => name),
        ['Mine']
      )
      const next = 'Test-' + randomUUID()
      await mine('me/password', { password: next, currentPassword: password }, { method: 'PUT' })
      assert.deepEqual(
        (await store.devices.find().lean()).map(({ name }) => name),
        ['Mine']
      )
      assert.equal(await store.sessions.countDocuments(), 0)
      owner.password = next
    }
  )

  await t.test('no internet address and no place, and nothing is left of a deleted account', async () => {
    const one = phone()
    await enter(one, { name: 'Google Pixel 8' })
    const kept = await store.devices.findOne({ name: 'Google Pixel 8' }).sort({ _id: -1 }).lean()
    assert.deepEqual(Object.keys(kept).sort(), [
      '_id',
      'channel',
      'expires',
      'first',
      'name',
      'secret',
      'user',
    ])
    const session = await store.sessions.findOne().lean()
    assert.ok(!/127\.0\.0\.1|::1/.test(JSON.stringify([kept, session])))
    await store.users.updateOne({ _id: kept.user }, { $set: { removed: new Date(0) } })
    await eraseAccount(store, kept.user)
    assert.deepEqual([await store.devices.countDocuments(), await store.sessions.countDocuments()], [0, 0])
  })
})

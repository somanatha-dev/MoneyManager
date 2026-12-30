const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startTest, createClient, join } = require('../db/testStore')
const { eraseAccount } = require('../db/cleaner')
const { createMessages } = require('./messages')
const { spaceOf } = require('./space')
const { tell } = require('./watch')
const { translate } = require('./where')
const {
  cleanNote,
  cleanPlace,
  cleanScreen,
  cleanWhat,
  placeOf,
} = require('../../../Frontend/src/domain/report.js')
const { isTight } = require('../../../Frontend/src/domain/reports.js')

const nobodysId = 'a'.repeat(24)
const day = 86400000

test('a report says which mistake it was, and nothing that somebody typed', () => {
  for (const said of [
    "TypeError: Cannot read properties of undefined (reading 'rows')",
    "TypeError: Cannot read property 'rows' of undefined",
    'TypeError: report.total is not a function',
    'TypeError: undefined is not a function',
    "ReferenceError: Property 'summary' doesn't exist",
    'RangeError: Invalid time value',
    'Error: Minified React error #310',
  ])
    assert.equal(cleanWhat(said), said)
  // The rest of a message can hold anything, so it ends where the known words end.
  assert.equal(
    cleanWhat('TypeError: x.map is not a function. (In Ravi 500)'),
    'TypeError: x.map is not a function'
  )
  assert.equal(
    cleanWhat('Error: Objects are not valid as a React child (found: Rent)').includes('Rent'),
    false
  )
  const secrets = ['Ravi', 'Rent', '4,500', '4500', '₹50', 'ravi@okbank', '98765', 'किराया', 'dinner']
  const typed = 'Rent for Ravi किराया ₹4,500 4500 ₹50 ravi@okbank 98765 43210 dinner'
  for (const words of [
    typed,
    'Error: ' + typed,
    `Error: Choose the first due date for ${typed}.`,
    `SyntaxError: Unexpected token 'R', "${typed}" is not valid JSON`,
    `SyntaxError: Cannot convert ${typed} to a BigInt`,
    `TypeError: Cannot use 'in' operator to search for 'x' in ${typed}`,
    `TypeError: Cannot create property 'x' on string '${typed}'`,
    `TypeError: Cannot read properties of undefined (reading '${typed}')`,
    `TypeError: "${typed}" is not a function`,
    `TypeError: ${typed} is not a function`,
    `TypeError: Iterator value ${typed} is not an entry object`,
    `Ravi: ${typed}`,
    `${typed}: x`,
    `Error: Invariant Violation: ${typed}`,
    `ValidationError: User validation failed: name: Path \`name\` (\`${typed}\`) is too long`,
  ]) {
    const clean = cleanWhat(words)
    for (const secret of secrets) assert.ok(!clean.includes(secret), clean)
    // Doing it twice, on the phone and on the server, changes nothing.
    assert.equal(cleanWhat(clean), clean)
  }
})

test('the place of a mistake has names of files and functions only', () => {
  const lines = [
    ['at total (https://money.example.test/assets/index-Bq_X1.js:12:3456)', 'total (index-Bq_X1.js:12:3456)'],
    ['total@https://money.example.test/assets/index-Bq_X1.js:12:3456', 'total (index-Bq_X1.js:12:3456)'],
    ['at total (address at index.android.bundle:1:234567)', 'total (index.android.bundle:1:234567)'],
    ['at total (address at /data/user/0/x/files/.expo-internal/0f3c9:1:2345)', 'total (app.bundle:1:2345)'],
    [
      'at async total (http://192.168.1.7:8081/node_modules/x/entry.bundle//&platform=android&dev=true:12:34)',
      'total (entry.bundle:12:34)',
    ],
    ['at C:\\Users\\Ravi Nair\\MoneyManager\\access.js:12:3', 'access.js:12:3'],
    ['at Object.<anonymous> (/home/ravi/x/access.js:12:3)', 'access.js:12:3'],
    ['Rent for Ravi 4500', ''],
    ['at Ravi 4500', ''],
    ['', ''],
  ]
  for (const [line, clean] of lines) {
    assert.deepEqual(cleanPlace([line]), clean ? [clean] : [])
    assert.deepEqual(cleanPlace([clean]), clean ? [clean] : [])
  }
  assert.equal(cleanPlace(Array(50).fill(lines[0][0])).length, 12)
  const error = Error('Rent@ravi.js:1:2\nat Ravi (rent.js:1:2)')
  assert.ok(placeOf(error).length && !/ravi|rent/i.test(placeOf(error).join()))
  assert.deepEqual([placeOf(null), placeOf('x'), placeOf({ stack: 7 })], [[], [], []])
  // What an extension of the browser does wrong is not ours.
  const theirs = 'at go (chrome-extension://abcdef/content.js:1:2)'
  assert.deepEqual(placeOf({ stack: 'Error\n' + theirs }), [])
  assert.deepEqual(placeOf({ stack: `Error\n${theirs}\n${lines[0][0]}` }), [lines[0][1]])
  for (const [screen, clean] of [
    ['Reports, entry', 'Reports, entry'],
    ['Ask/65f0', ''],
    ['Rent 4500', ''],
  ])
    assert.equal(cleanScreen(screen), clean)
})

test('what somebody writes keeps its sense and loses its numbers', () => {
  assert.equal(
    cleanNote(' I added ₹50, then 1,25,000 and Rs. 20 and 5 lakh for ravi@okbank, call 98765 43210 '),
    'I added #, then # and # and # for [contact], call [number]'
  )
  assert.equal(cleanNote('Nothing happened on step 2'), 'Nothing happened on step 2')
  assert.equal(
    cleanNote('20 rs, ₹ 5, INR 9.50, 2 crore, 5k, 4500. ४५०० and 5 kids at 9.30'),
    '#, #, #, #, #, #. # and 5 kids at #'
  )
  assert.equal(cleanNote('x'.repeat(900)).length, 500)
  assert.equal(cleanNote(undefined), '')
})

test('no text can keep the server busy', () => {
  const long = 50000
  const started = performance.now()
  for (const text of [
    '0'.repeat(long),
    '0,'.repeat(long),
    '₹'.repeat(long),
    ' '.repeat(long),
    'a'.repeat(long),
    '$.hbc&' + '$.js&'.repeat(long),
    'address at ' + ':1'.repeat(long),
    'at ' + 'a.'.repeat(long),
    '('.repeat(long) + ':1:1',
    'Error: ' + 'a'.repeat(long),
    "TypeError: Cannot read property '" + 'a1'.repeat(long),
  ]) {
    cleanNote(text)
    cleanWhat(text)
    cleanPlace([text])
    cleanScreen(text)
  }
  // It takes about 20 ms. With the time growing by the square of the length it would be minutes.
  assert.ok(performance.now() - started < 2000)
})

test('reports', async (t) => {
  const { config, owner, store, close } = await startTest({ reportsPerHour: 1000 })
  t.after(close)
  const { email, password } = owner
  const boss = createClient(config)
  await boss('auth/sessions', { email, password }, { status: 201 })
  const guest = async (name, role = 'Member') => {
    const client = createClient(config)
    const person = { name, email: name.toLowerCase() + '@example.test', role, password: 'Test-password-1' }
    const { id } = await join(boss, client, person)
    return { client, id }
  }
  const ravi = await guest('Ravi')
  const admin = await guest('Bela', 'Admin')
  const crash = {
    kind: 'crash',
    what: "TypeError: Cannot read properties of undefined (reading 'rows')",
    place: ['at total (index.android.bundle:1:2345)', 'at draw (index.android.bundle:1:99)'],
    screen: 'Reports, entry',
    app: '2.0.0 (12)',
    system: 'Android 17',
    device: 'Google Pixel 8',
  }
  const report = (client, more = {}, status = 202) => client('reports', { ...crash, ...more }, { status })
  const listOf = async () => (await boss('admin/reports')).data.reports

  await t.test('the same mistake twice is one report', async () => {
    await report(ravi.client, { ago: 86400 })
    await report(ravi.client)
    const [found, ...rest] = await listOf()
    assert.equal(rest.length, 0)
    const { id, first, last, ...others } = found
    assert.deepEqual(others, {
      ...{ who: 'Ravi', kind: 'crash', source: 'phone', state: 'new', count: 2 },
      ...{
        what: crash.what,
        screen: crash.screen,
        app: crash.app,
        system: crash.system,
        device: crash.device,
      },
    })
    assert.equal(Date.parse(last) - Date.parse(first), day)
    const { data } = await boss('admin/reports/' + id)
    assert.deepEqual(
      [data.place, data.note],
      [['total (index.android.bundle:1:2345)', 'draw (index.android.bundle:1:99)'], '']
    )
    // Two at the same time are counted as well.
    await Promise.all([report(ravi.client), report(ravi.client), report(ravi.client)])
    assert.equal((await listOf())[0].count, 5)
    // Another person, another version or another place is another report.
    await report(admin.client)
    await report(ravi.client, { app: '2.0.1 (13)' })
    await report(ravi.client, { place: ['at other (index.android.bundle:1:7)'] })
    assert.equal((await listOf()).length, 4)
  })

  await t.test('what a person writes belongs to the crash that was sent before', async () => {
    const mine = async () => (await listOf()).find((x) => x.count === 5)
    await report(ravi.client, { added: true, note: 'I tapped on ₹4,500 for $count' })
    const { id } = await mine()
    const { data } = await boss('admin/reports/' + id)
    assert.equal(data.note, 'I tapped on # for $count')
    // It stays there when the same thing happens again.
    await report(ravi.client)
    assert.equal((await boss('admin/reports/' + id)).data.note, 'I tapped on # for $count')
  })

  await t.test('seen, solved, and new again when it comes back', async () => {
    const [{ id }] = await listOf()
    const change = async (state) =>
      (await boss('admin/reports/' + id, { state }, { method: 'PATCH' })).data.state
    const stateOf = async () => (await boss('admin/reports/' + id)).data
    const { app, place } = await stateOf()
    const again = () => report(ravi.client, { app, place })
    assert.equal(await change('seen'), 'seen')
    await again()
    assert.equal((await stateOf()).state, 'seen')
    assert.equal(await change('solved'), 'solved')
    await again()
    assert.equal((await stateOf()).state, 'new')
    await boss('admin/reports/' + id, { state: 'new' }, { method: 'PATCH', status: 422 })
    await boss('admin/reports/' + id, null, { method: 'DELETE' })
    for (const [method, body] of [['GET'], ['DELETE'], ['PATCH', { state: 'seen' }]])
      for (const gone of [id, nobodysId, 'x'])
        await boss('admin/reports/' + gone, body, { method, status: 404 })
  })

  await t.test('only the super admin reads them, without typing a password again', async () => {
    const [{ id }] = await listOf()
    for (const { client } of [ravi, admin])
      for (const [method, path, body] of [
        ['GET', ''],
        ['GET', '/' + id],
        ['PATCH', '/' + id, { state: 'seen' }],
        ['DELETE', '/' + id],
      ])
        await client('admin/reports' + path, body, { method, status: 403 })
    await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
    await boss('admin/reports/' + id, { state: 'seen' }, { method: 'PATCH' })
    await store.sessions.updateMany({}, { $set: { created: new Date() } })
  })

  await t.test('nothing private gets in, whatever an app sends', async () => {
    await store.reports.deleteMany({})
    await report(ravi.client, {
      what: 'Error: Rent for Mira is ₹4,500',
      place: ['Rent for Mira 4500', 'at Mira 4500 (x)', '$name'],
      screen: 'Rent 4500',
      app: 'Mira',
      system: 'Rent 4500',
      device: '$user',
      note: 'mira@okbank',
    })
    const [stored] = await store.reports.find().lean()
    assert.deepEqual(
      [stored.what, stored.place, stored.screen, stored.app, stored.system, stored.device, stored.note],
      ['Error', [], '', '', '', '$user', '[contact]']
    )
    assert.ok(!/Mira|Rent|4,?500/.test(JSON.stringify(stored)))
    // More than fits is refused.
    await report(ravi.client, { note: 'x'.repeat(501) }, 422)
    await report(ravi.client, { place: Array(13).fill('x') }, 422)
    await report(ravi.client, { salary: 5 }, 422)
  })

  await t.test('switched off, only what somebody writes is sent', async () => {
    await store.reports.deleteMany({})
    await ravi.client('me/preferences', { reports: false }, { method: 'PATCH' })
    await report(ravi.client)
    assert.equal((await listOf()).length, 0)
    await report(ravi.client, { note: 'It closed by itself' })
    assert.deepEqual(
      (await listOf()).map(({ who, count }) => [who, count]),
      [['Ravi', 1]]
    )
  })

  await t.test('a mistake of the server itself is there too', async () => {
    await store.reports.deleteMany({})
    const find = store.sessions.find
    t.after(() => (store.sessions.find = find))
    store.sessions.find = () => null.rows
    const said = console.error
    console.error = () => {}
    await admin.client('auth/devices', null, { status: 500 })
    // Ravi has switched reports off, so nobody is named.
    await ravi.client('auth/devices', null, { status: 500 })
    // It is written without anybody waiting for it.
    while ((await listOf()).length < 2) await new Promise((done) => setTimeout(done, 20))
    // A mistake while writing it down changes nothing about the answer.
    const { collection } = store.reports
    const write = collection.findOneAndUpdate
    collection.findOneAndUpdate = () => {
      throw Error('no')
    }
    await admin.client('auth/devices', null, { status: 500 })
    collection.findOneAndUpdate = write
    console.error = said
    store.sessions.find = find
    const found = await listOf()
    assert.deepEqual(found.map(({ who }) => who).sort(), ['', 'Bela'])
    for (const { source, what, screen, id } of found) {
      assert.deepEqual([source, screen], ['server', 'GET /auth/devices'])
      assert.equal(what, "TypeError: Cannot read properties of null (reading 'rows')")
      assert.match((await boss('admin/reports/' + id)).data.place[0], /reports\.test\.js:\d+:\d+/)
    }
  })

  await t.test('nobody can fill the database, and an erased account leaves none', async () => {
    const { client, id } = await guest('Mira')
    for (let i = 0; i < 104; i++) await report(client, { place: [`at x (a.js:1:${i})`] })
    assert.equal(await store.reports.countDocuments({ user: id }), 100)
    assert.equal(await store.reports.countDocuments({ user: id, place: 'x (a.js:1:0)' }), 0)
    await store.users.updateOne({ _id: id }, { $set: { removed: new Date(Date.now() - 31 * day) } })
    await eraseAccount(store, id)
    assert.equal(await store.reports.countDocuments({ user: id }), 0)
    config.reportsPerHour = 1
    const eager = (await guest('Eager')).client
    await report(eager)
    await report(eager, {}, 429)
    config.reportsPerHour = 1000
  })

  await t.test('the size of the database comes along', async () => {
    const { space } = (await boss('admin/reports')).data
    assert.ok(space.used > 1000 && space.most === 512 * 1024 * 1024)
    assert.deepEqual([isTight({ used: 69, most: 100 }), isTight({ used: 70, most: 100 })], [false, true])
    // A free cluster of Atlas knows a question of its own, which counts all of its databases.
    const atlas = {
      db: { db: { command: async (x) => (x.atlasSize ? { dataSize: 5, indexSize: 6 } : assert.fail()) } },
    }
    assert.equal((await spaceOf(atlas)).used, 11)
  })

  await t.test('an email says that something is new, once a day and without a name', async () => {
    await store.reports.deleteMany({})
    await store.emailbudget.deleteMany({})
    const sent = []
    const smtp = { sendMail: async (mail) => sent.push(mail) }
    const env = { SMTP_URL: 'smtp://127.0.0.1:1025', MAIL_FROM: 'MoneyManager <no-reply@money.test>' }
    const settings = { ...createMessages(env, { store, smtp }), origin: config.origin }
    const now = Date.now()
    await store.users.updateOne({ email }, { $set: { verified: true } })
    await tell(store, settings, now)
    assert.equal(sent.length, 0)
    await report(admin.client)
    await Promise.all([tell(store, settings, now + 1000), tell(store, settings, now + 1000)])
    assert.deepEqual(
      sent.map(({ to }) => to),
      [email]
    )
    assert.match(sent[0].text, /There is a new report for you/)
    assert.ok(!/Bela|Reports page|TypeError/.test(sent[0].text))
    await report(admin.client, { app: '3.0.0 (20)' })
    await tell(store, settings, now + 3600000)
    assert.equal(sent.length, 1)
    // What came in the meantime is told the next day, although nothing else happens then.
    await store.reports.updateMany({}, { $set: { last: new Date(now + 2000) } })
    await tell(store, settings, now + day + 2000)
    assert.equal(sent.length, 2)
    await tell(store, settings, now + 3 * day)
    assert.equal(sent.length, 2)
    // To nobody whose address may be wrong, and not without a way to send.
    await store.emailbudget.deleteMany({})
    await tell(store, {}, now + 9 * day)
    await store.users.updateOne({ email }, { $set: { verified: false } })
    await tell(store, settings, now + 9 * day)
    assert.equal(sent.length, 2)
  })
})

test('lines of a finished file are found again in the code', async () => {
  // Its first letter comes from the third line of src/pages/a.js, and the eleventh from a package.
  const map = {
    version: 3,
    sources: ['../../src/pages/a.js', '../node_modules/react-dom/cjs/b.js'],
    names: [],
    mappings: 'AAEA,UCFA',
  }
  const mapFor = async (file) => (file === 'index-1.js' ? JSON.stringify(map) : Promise.reject(Error('no')))
  assert.deepEqual(
    await translate(['total (index-1.js:1:1)', 'qe (index-1.js:1:12)', 'z (old-2.js:1:1)'], mapFor),
    ['total (pages/a.js:3)', 'react-dom/cjs/b.js:1', 'z (old-2.js:1:1)']
  )
})

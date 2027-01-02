// Installs the finished app on a pretend phone and uses it the way a person does. A mistake in the native part shows
// nowhere else: version 2.0.0 closed at every start, although all tests were green. GitHub does this before each new build,
// see .github/workflows/start.yml. Nothing here touches the real server.
//
//   node ops/start.js prepare       points the app at the pretend server, before it is built. Only on a machine of GitHub
//   node ops/start.js <file.apk>    needs a running emulator, adb, and the database of "npm run db"
const { execFileSync } = require('node:child_process')
const { readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const name = 'in.falconaut.moneymanager'
const port = 4080
const nearby = 'http://127.0.0.1:' + port
const pin = '274951'
const sleep = (time) => new Promise((done) => setTimeout(done, time))

/** The rest stays exactly as it is, because the native part is what is tried. */
function prepare() {
  // Somewhere else it would end up in the real app.
  if (!process.env.GITHUB_ACTIONS) throw Error('Only a machine of GitHub may do this.')
  const change = (file, edit) => {
    const place = path.join(root, 'Frontend-Mobile', file)
    const value = JSON.parse(readFileSync(place, 'utf8'))
    edit(value)
    writeFileSync(place, JSON.stringify(value, null, 2) + '\n')
  }
  change('src/lib/address.json', (value) => (value.server = nearby))
  change('app.json', ({ expo }) => {
    // Otherwise a fix from Expo could take the place of what is tried here.
    expo.updates.url = nearby + '/no-fixes'
    const [, options] = expo.plugins.find(([plugin]) => plugin === 'expo-build-properties')
    options.android.usesCleartextTraffic = true
  })
}

// ---- The phone

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const shell = (...args) => adb('shell', ...args)
const quietly = (task) => {
  try {
    return task()
  } catch {
    return ''
  }
}
/** Why the app was closed, in the words of the phone, or nothing. */
/** Why the app was closed, or why its pages went away while it stayed open and empty. */
function crash() {
  const closed = quietly(() => adb('logcat', '-b', 'crash', '-d', '-v', 'raw')).trim()
  if (
    closed ||
    !quietly(() => adb('logcat', '-d', '-e', 'Destroying ReactInstance', '-v', 'raw')).includes('React')
  )
    return closed
  const lines = quietly(() => adb('logcat', '-d', '-v', 'brief')).split('\n')
  const ours = lines.filter((line) => /^E\/unknown:|ReactNativeJS/.test(line))
  return 'It went on without any pages.\n' + ours.slice(0, 25).join('\n')
}

/** What the tool said that reads the screen, when it could not. */
let trouble = ''
/** Everything that can be seen, as a screen reader would find it. */
function look() {
  const said = quietly(() => shell('uiautomator dump /sdcard/look.xml 2>&1; true'))
  const xml = quietly(() => shell('cat /sdcard/look.xml 2>/dev/null; true'))
  if (!xml.includes('<node ')) {
    trouble = said.trim().split('\n').at(-1) || 'no answer'
    // It sometimes hangs on a slow machine, and then only a new one helps.
    quietly(() => shell('pkill -f uiautomator; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; true'))
  }
  quietly(() => shell('rm', '-f', '/sdcard/look.xml'))
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const get = (key) => (new RegExp(` ${key}="([^"]*)"`).exec(node)?.[1] ?? '').replaceAll('&amp;', '&')
    const [left, top, right, bottom] = (get('bounds').match(/\d+/g) ?? []).map(Number)
    const isField = get('class').endsWith('EditText')
    return {
      isField,
      words: [get('text'), get('content-desc')],
      at: [(left + right) / 2, (top + bottom) / 2],
    }
  })
}
const seen = (words) => (node) => node.words.some((text) => (words.test ? words.test(text) : text === words))
async function see(words, seconds = 90) {
  let nodes = []
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(700)) {
    const why = crash()
    if (why) throw Object.assign(Error('The app was closed.\n' + why), { ofTheApp: true })
    nodes = look()
    const found = nodes.filter(seen(words))
    if (found.length) return found.at(-1)
  }
  const shown = nodes.flatMap(({ words }) => words).filter(Boolean)
  const there = [...new Set(shown)].join(' | ').slice(0, 900) || `nothing that can be read (${trouble})`
  throw Error(`"${words}" did not appear. There is: ${there}`)
}
const press = async ({ at }) => {
  shell('input', 'tap', ...at.map(String))
  await sleep(500)
}
const tap = async (words) => press(await see(words))
/** For something in a page that may still be scrolling. Like a person, it taps again when nothing happens. */
async function open(words, expected) {
  let why = ''
  for (let i = 0; i < 4; i++) {
    let [before, now] = [null, await see(words)]
    for (let j = 0; j < 5 && String(before?.at) !== String(now.at); j++)
      [before, now] = [now, await see(words)]
    await press(now)
    const came = await see(expected, 12).catch((error) => {
      if (error.ofTheApp) throw error
      why = `It was tapped at ${now.at}. ${error.message}`
    })
    if (came) return
  }
  throw Error(`"${words}" was tapped, and "${expected}" did not come. ${why}`)
}
/**
 * Scrolls down until it is well on the screen. What is only just there lies below the buttons of Android, which keep
 * every tap for themselves.
 */
async function reach(words) {
  const height = Number(/(\d+)\s*$/.exec(shell('wm', 'size').trim())[1])
  for (let i = 0; i < 8; i++) {
    const there = look().filter(seen(words)).at(-1)
    if (there && there.at[1] < height * 0.75) return
    shell('input', 'swipe', '500', '1500', '500', '900', '300')
    await sleep(600)
  }
}
/** A page with what is on it. Once there was only its top, and nobody noticed for weeks. */
async function whole(page, card) {
  await see(page)
  await see(card, 30).catch((error) => {
    throw Object.assign(error, { ofTheApp: true })
  })
}
/** Waits until it is no longer there. Pages that are covered are still in the list, so this is how one notices a change. */
async function gone(words, seconds = 60) {
  for (const until = Date.now() + seconds * 1000; Date.now() < until; await sleep(700))
    if (!look().some(seen(words))) return
  throw Error(`"${words}" did not go away.`)
}
async function type(words, text) {
  await see(words)
  // Only the field. Its title has the same words, and so may a page that is covered.
  const field = look().find((node) => node.isField && seen(words)(node))
  await press(field ?? (await see(words)))
  // The address of whoever was here before may still be there.
  shell('input', 'keyevent', 'KEYCODE_MOVE_END', ...Array(40).fill('KEYCODE_DEL'))
  shell('input', 'text', text)
  shell('input', 'keyevent', 'KEYCODE_ENTER')
  await sleep(500)
}
/** After each key it looks at the dots. On a slow machine a tap gets lost now and then, and a person would see that too. */
async function digits() {
  await see('0 of 6 digits')
  for (const [i, digit] of [...pin].entries()) {
    const before = seen(`${i} of 6 digits`)
    const key = await see(digit)
    for (let tries = 0; tries < 5; tries++) {
      await press(key)
      // The sixth one leads on by itself.
      if (!look().some(before)) break
    }
  }
}
const begin = () => shell('am', 'start', '-W', '-n', name + '/.MainActivity')
const end = () => shell('am', 'force-stop', name)
const goTo = (page) =>
  shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', 'moneymanager://' + page, name)

async function use(apk) {
  const { startTest, createClient } = require('../Backend/src/db/testStore')
  const { fresh, clock } = require('../Frontend/src/domain/model.js')
  const { migrateLedger } = require('../Frontend/src/domain/storage.js')
  const test = await startTest({ now: () => Date.now() })
  const step = async (what, task) => {
    console.log(what)
    await task().catch((error) => {
      error.message = `${what}: ${error.message}`
      throw error
    })
  }
  try {
    const { config, owner, boss, store } = test
    const client = createClient(config)
    await client('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
    const today = clock().slice(0, 10)
    const ledger = { ...migrateLedger(fresh(today)), enabled: false }

    /** The app reads this when it starts. */
    const movement = (on) => {
      for (const scale of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'])
        shell('settings', 'put', 'global', scale, on ? '1' : '0')
    }
    movement(false)
    quietly(() => shell('settings', 'put', 'secure', 'autofill_service', 'null'))
    // The screen would go dark while something takes long.
    quietly(() => shell('svc power stayon true; settings put system screen_off_timeout 1800000'))
    // "Pixel Launcher isn't responding" would lie over our app. Why ours was closed is read from the log.
    quietly(() =>
      shell(
        'settings put global hide_error_dialogs 1; am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS'
      )
    )
    quietly(() => adb('uninstall', name))
    adb('install', '-r', apk)
    adb('logcat', '-b', 'all', '-c')

    movement(true)
    const { addAccount } = require('../Backend/src/db/testStore')
    const { shift, pad } = require('../Frontend/src/domain/model.js')
    const shop = { email: 'shop@example.test', name: 'Corner shop', phone: '9000000003', password: 'Test-shop-12345' }
    await addAccount(store, shop)
    const big = (seed) => {
      const db = { ...migrateLedger(fresh(shift(today, -730))), enabled: false }
      let n = seed
      const next = (k) => (n = (n * 1103515245 + 12345) % 2147483648) % k
      for (let d = 0; d <= 730; d++)
        for (let i = 0, k = 1 + next(5); i < k; i++)
          db.rows.push({ id: `r${seed}-${d}-${i}`, type: 'expense', amount: (20 + next(900)) * 100, cat: ['veg', 'fruit', 'food', 'car'][next(4)], level: next(3), fixed: false, note: ['Lunch', 'Auto ride', 'Market', 'Coffee', ''][next(5)], date: shift(today, d - 730), time: pad(8 + next(12)) + ':' + pad(next(60)) })
      for (let m = 0; m < 24; m++) db.rows.push({ id: `s${seed}-${m}`, type: 'salary', amount: 9000000, note: 'Salary', date: shift(today, -m * 31 - 3), time: '09:00' })
      const seen = new Set()
      db.rows = db.rows.filter((r) => r.type !== 'salary' || (!seen.has(r.date.slice(0, 7)) && seen.add(r.date.slice(0, 7))))
      db.rows = db.rows.filter((r) => r.date + 'T' + r.time < clock() && r.date >= db.start)
      db.rates = [{ since: today.slice(0, 7), salary: 9000000, payday: 1 }]
      db.plans = [{ since: today.slice(0, 7), budget: 5000000, fixed: 0, fixedDay: 1 }]
      return db
    }
    for (const [who, seed] of [[owner, 7], [shop, 11]]) {
      const c = createClient(config)
      await c('auth/sessions', { email: who.email, password: who.password }, { status: 201 })
      const { data } = await c('imports/validate', { ledger: big(seed) })
      await c('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
    }
    const log = (words) => shell('log', '-t', 'STEP', words)
    const gfx = async (title, act, wait = 2500) => {
      shell('dumpsys gfxinfo ' + name + ' reset > /dev/null')
      log(title)
      await act()
      await sleep(wait)
      const said = shell('dumpsys gfxinfo ' + name)
      const get = (w) => new RegExp(w + ':\\s*([^\\n]*)').exec(said)?.[1]
      console.log(`GFX ${title}: frames ${get('Total frames rendered')} janky ${get('Janky frames')} p50 ${get('50th percentile')} p90 ${get('90th percentile')} p99 ${get('99th percentile')}`)
    }
    const signIn = async ({ email, password }) => {
      await type('Email', email)
      await type('Password', password)
    }
    begin()
    await see('Welcome back')
    adb('reverse', 'tcp:' + port, 'tcp:' + new URL(config.origin).port)
    await signIn(owner)
    await see('Add an entry')
    await sleep(6000)
    for (const who of [shop, boss]) {
      goTo('profile')
      await open('Add account', 'Back')
      await signIn(who)
      await gone('Back')
      await sleep(5000)
      if (who === boss) break
    }
    await open('Switch account', 'Choose an account')
    const spot = async (w) => see(w)
    let at = await spot('Test owner')
    await gfx('picker to owner', () => press(at))
    await see('Add an entry')
    for (let i = 0; i < 4; i++)
      for (const [label, other] of [['Corner shop', shop], ['Test owner', owner]]) {
        await sleep(1500)
        at = await spot(/^Your profile/)
        await gfx('open profile', () => press(at))
        at = await spot(new RegExp('^Switch to ' + label))
        await gfx('switch to ' + label, () => press(at))
        await see('Add an entry')
      }
    const tabs = {}
    for (const t of ['Activity', 'Plan', 'Reports', 'Home']) tabs[t] = await spot(t)
    for (let i = 0; i < 3; i++)
      for (const t of ['Activity', 'Plan', 'Reports', 'Home']) await gfx('tab ' + t, () => press(tabs[t]), 1500)
    at = await spot('Add an entry')
    for (let i = 0; i < 3; i++) {
      await gfx('entry sheet', () => press(at), 1800)
      shell('input', 'keyevent', 'KEYCODE_BACK')
      await sleep(600)
      shell('input', 'keyevent', 'KEYCODE_BACK')
      await sleep(1200)
      begin()
      await see('Add an entry')
    }
    for (let i = 0; i < 3; i++) {
      await sleep(1500)
      at = await spot(/^Your profile/)
      await press(at)
      at = await spot(/^Switch to Test boss/)
      await gfx('switch to boss', () => press(at))
      await open('Switch account', 'Choose an account')
      at = await spot('Test owner')
      await gfx('boss to owner', () => press(at))
      await see('Add an entry')
    }
    console.log('STACK root ' + quietly(() => adb('root')))
    await sleep(4000)
    quietly(() => adb('reverse', 'tcp:' + port, 'tcp:' + new URL(config.origin).port))
    for (let i = 0; i < 4; i++) {
      end()
      await sleep(1500)
      log('cold start')
      console.log('START ' + begin().replace(/\s+/g, ' ').slice(0, 300))
      if (i) {
        // What is it doing in the second in which nothing answers?
        const said = quietly(() => shell('for i in 1 2 3 4 5 6 7 8; do echo "==== $(date +%s.%N)"; debuggerd -b $(pidof ' + name + ') 2>&1; done'))
        for (const part of said.split('==== ').slice(1)) {
          const time = part.slice(0, 14)
          for (const thread of part.split(/\n\n/)) {
            if (!/"(mqt_v_js|mqt_js|.*moneymanager|main)"/.test(thread.split('\n')[0]) && !/^"(mqt_v_js|mqt_js)/m.test(thread)) continue
            console.log('STACK ' + time + ' ' + thread.split('\n').slice(0, 34).map((l) => l.trim().replace(/\/data\/app\/[^ ]*\//, '').slice(0, 170)).join('\nSTACK   '))
          }
        }
        if (!said) console.log('STACK nothing')
      }
      await sleep(5000)
    }
    console.log(adb('logcat', '-d', '-v', 'epoch').split('\n').filter((l) => /PERF|BENCH|STEP|Displayed/.test(l)).map((l) => l.trim().slice(0, 220)).join('\n'))
    console.log('The app starts and works.')
  } finally {
    await test.close()
  }
}

module.exports = { seen }
if (require.main === module) {
  const [what] = process.argv.slice(2)
  /** The machine may be slow or stuck. Then the whole journey starts over, twice at most. A mistake of the app never does. */
  async function patiently() {
    for (let tries = 1; ; tries++)
      try {
        return await use(path.resolve(what))
      } catch (error) {
        if (error.ofTheApp || tries === 3) throw error
        console.log(`Once more, because it got stuck. ${error.message}`)
      }
  }
  const task = what === 'prepare' ? async () => prepare() : patiently
  task().then(
    () => process.exit(0),
    (error) => {
      const words = error.message.slice(0, 3500)
      console.error(words)
      // Next to the check, also for somebody who may not read the whole log.
      if (process.env.GITHUB_ACTIONS)
        console.log(
          '::error title=The app on a phone::' + words.replaceAll('%', '%25').replace(/\r?\n/g, '%0A')
        )
      process.exit(1)
    }
  )
}

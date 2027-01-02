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
async function open(words, expected, seconds = 12) {
  let why = ''
  for (let i = 0; i < 4; i++) {
    let [before, now] = [null, await see(words)]
    for (let j = 0; j < 5 && String(before?.at) !== String(now.at); j++)
      [before, now] = [now, await see(words)]
    await press(now)
    const came = await see(expected, seconds).catch((error) => {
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
  const { countTitle, countYes } = require('../Frontend/src/domain/counted.js')
  const test = await startTest({ now: () => Date.now(), email: () => 'ok' })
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
    const { data } = await client('imports/validate', { ledger })
    await client('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
    // With an entry there is something on every page.
    await client('entries', { type: 'expense', amount: 5000, cat: 'food', date: today, time: '00:01' })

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

    await step('It starts without a connection', async () => {
      begin()
      await see('Welcome back')
    })
    const signIn = async ({ email, password }) => {
      await type('Email', email)
      await type('Password', password)
    }
    /** The first page of the super admin page, with its chart. */
    const people = /^\d+ (person|people) in the last 7 days$/
    await step('The super admin signs in, and finds the super admin page', async () => {
      adb('reverse', 'tcp:' + port, 'tcp:' + new URL(config.origin).port)
      await signIn(boss)
      await see('Super admin')
      await see('Everything works')
      await see(people)
      await open('Health', 'Right now')
      if (look().some(seen('Add an entry'))) throw Object.assign(Error('There is money.'), { ofTheApp: true })
    })
    await step('A switch for everyone goes off and on again', async () => {
      await open('Controls', 'AI for everyone')
      await open('AI for everyone', 'For a week')
      await open('For a week', /^Off until \w+ \d+ \w+$/)
      await open('AI for everyone', 'Each account: more')
      const { off } = await store.rules.findById('all').lean()
      if (off?.ai) throw Object.assign(Error('It is still off.'), { ofTheApp: true })
    })
    await step('Somebody is suspended, reads why, and is let in again', async () => {
      await open('People', 'Create account')
      await reach(/^Test owner/)
      await open(/^Test owner/, /^Suspend or lock/)
      await open(/^Suspend or lock/, 'Suspend Test')
      await open('Suspend Test', 'Lift it')
      const { stopped } = await store.users.findOne({ email: owner.email }).lean()
      if (!stopped?.until) throw Object.assign(Error('Nobody was suspended.'), { ofTheApp: true })
      await client('bootstrap', null, { status: 401 })
      const { email, password } = owner
      const asked = await createClient(config)('auth/sessions', { email, password }, { status: 403 })
      if (asked.error.code !== 'SUSPENDED') throw Error('The server does not say why.')
      await open('Lift it', /^Suspend or lock/)
      await tap('Close')
    })
    await step('It starts again right there, and no address leads to money', async () => {
      end()
      begin()
      await see('Super admin')
      goTo('profile')
      await sleep(3000)
      await open('You', 'Quick settings')
    })
    await step('An account with money comes beside it, without signing out', async () => {
      // The page below has "Email" and "Password" as well, so they would not show that the new one is there.
      await open('Add account', 'Back')
      await signIn(owner)
      await gone('Back')
      await see('Add an entry')
    })
    await step('Everybody is asked once whether it may be counted what they use', async () => {
      await see(countTitle)
      await reach(countYes)
      await tap(countYes)
      await gone(countTitle)
      const answer = async () => (await store.users.findOne({ email: owner.email }).lean()).prefs?.counted
      for (let i = 0; i < 20 && !(await answer()); i++) await sleep(700)
      if (!(await answer())) throw Error('The answer did not arrive.')
    })
    await step('The form for an entry offers what was used last, and says where the keys write', async () => {
      await open('Add an entry', 'Save and next')
      // The category of the only entry. It comes first, and then the form is ready for the next one.
      for (const key of ['7', '00']) await tap(key)
      await tap('Dining')
      await open('Save and next', /^Dining, /)
      for (let i = 0; i < 20 && !(await store.entries.countDocuments({ amount: 70000 })); i++)
        await sleep(700)
      if (!(await store.entries.countDocuments({ amount: 70000 }))) throw Error('The entry did not arrive.')
      await tap('Close')
      await gone('Save and next')
    })
    await step(
      'An amount gets its commas, and the cursor stays behind the digit that was typed',
      async () => {
        goTo('plan')
        await open(/^Salary/, 'Monthly salary')
        const field = () => look().find((node) => node.isField && seen('Monthly salary')(node))
        const says = async (amount) => {
          for (let i = 0; i < 12 && !field()?.words.includes(amount); i++) await sleep(700)
          const { words } = field() ?? { words: [] }
          if (!words.includes(amount))
            throw Object.assign(Error(`It says "${words.join(', ')}" and not ${amount}.`), { ofTheApp: true })
        }
        await press(field())
        shell('input', 'text', '95000')
        await says('95,000')
        // In front of everything, and then digit after digit in the middle.
        shell('input', 'keyevent', 'KEYCODE_MOVE_HOME')
        for (const digit of '12') {
          shell('input', 'text', digit)
          await sleep(600)
        }
        await says('12,95,000')
        shell('input', 'keyevent', 'KEYCODE_DEL')
        await says('1,95,000')
        shell('input', 'keyevent', 'KEYCODE_BACK')
        await sleep(600)
        await tap('Close')
        await gone('Monthly salary')
      }
    )
    // All pages change at once, which Android does not always take well. So it happens more than once.
    const around = async (times) => {
      for (let i = 0; i < times; i++) {
        goTo('profile')
        await open(/^Switch to Test boss/, 'Health')
        await whole('Health', people)
        // The rays around the circles turn for a while, and the screen can only be read once they rest.
        await open('Switch account', 'Choose an account', 40)
        await open('Test owner', 'Add an entry')
        await gone('Choose an account')
        await whole('Add an entry', /^No spending limit yet/)
      }
    }
    await step('The circles lead from one to the other', () => around(3))
    await step('It starts again, and asks which account', async () => {
      end()
      movement(true)
      begin()
      await see('Choose an account')
      await open('Test owner', 'Add an entry')
    })
    await step('The circles lead from one to the other, with all movement', () => around(5))
    await step('Without movement again, for the rest', async () => {
      end()
      movement(false)
      begin()
      await open(/^Test boss/, 'Health')
      await whole('Health', people)
    })
    await step(
      'Signing out of one opens the other, and signing out of that one leads to the sign-in page',
      async () => {
        await open('You', 'Quick settings')
        await open('Sign out', 'Stay')
        await tap('Sign out')
        await gone(people)
        await see('Add an entry')
        goTo('profile')
        await open('Sign out', 'Stay')
        await tap('Sign out')
        await see('Welcome back')
        await signIn(boss)
        await see(people)
        await open('You', 'Quick settings')
        await open('Sign out', 'Stay')
        await tap('Sign out')
        await see('Welcome back')
        await signIn(owner)
        await see('Add an entry')
      }
    )
    await step('It goes to the background and comes back', async () => {
      shell('input', 'keyevent', 'KEYCODE_HOME')
      await sleep(3000)
      begin()
      await see('Add an entry')
    })
    await step('The app lock is switched on', async () => {
      goTo('profile')
      await see('Quick settings')
      await reach('App lock')
      await open('App lock', '1')
      await digits()
      await see(/^Type it once more/)
      await digits()
      // In the list, where it stays. The message at the bottom is gone after a few seconds, and this phone is slow.
      await see('App lock, Password only')
    })
    await step('It starts again, locked, without a connection', async () => {
      adb('reverse', '--remove-all')
      end()
      begin()
      await see(/^Hello, /)
      await digits()
      await see('Add an entry')
    })
    await step('Nothing went wrong on the way', async () => {
      adb('reverse', 'tcp:' + port, 'tcp:' + new URL(config.origin).port)
      await sleep(8000)
      const reports = await store.reports.find().lean()
      const words = reports.map(({ kind, what, place }) =>
        [kind, what, ...place.slice(0, 4)].filter(Boolean).join(' ')
      )
      if (words.length || crash())
        throw Object.assign(Error([...words, crash()].join('\n')), { ofTheApp: true })
    })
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

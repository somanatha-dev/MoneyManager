// Everything that goes out to the phones. GitHub runs it, see .github/workflows/phones.yml and DEPLOY.md, Small fixes.
//
//   node ops/phones.js native          does the app on the phones have the native part that this code needs?
//   node ops/phones.js native --write  remembers the native part of a new version, before it is built
//   node ops/phones.js build           builds a new app
//   node ops/phones.js try "What is new"   sends a fix to the phone that gets fixes first
//   node ops/phones.js everyone        sends exactly that fix to everybody
//   node ops/phones.js back try        takes the last one back, from the first phone or with "everyone" from all
//
// All but the first two need EXPO_TOKEN, and EAS_CLI with the place of Expo's command line.
const { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { createRequire } = require('node:module')
const path = require('node:path')

const app = path.join(__dirname, '../Frontend-Mobile')
const read = (file) => JSON.parse(readFileSync(path.join(app, file), 'utf8'))
const channels = { try: 'preview', everyone: 'production' }
/** Words for the person. Nothing else went wrong. */
const stop = (message) => Object.assign(Error(message), { public: true })

// ---- The native part

/** Everything that cannot be changed over the air: packages with native code, permissions, icons, Expo itself. */
async function nativePart() {
  const from = createRequire(path.join(app, 'package.json'))
  const { createFingerprintAsync, SourceSkips } = from('expo/fingerprint')
  // These never reach a phone. The version is compared by itself.
  const { ExpoConfigVersions, GitIgnore, PackageJsonScriptsAll } = SourceSkips
  const sourceSkips = ExpoConfigVersions | GitIgnore | PackageJsonScriptsAll
  return createFingerprintAsync(app, { platforms: ['android'], silent: true, sourceSkips })
}
/** What is wrong with `known`, the native part of each version, when this is the native part now. */
function nativeProblem(known, version, now) {
  if (!known[version])
    return `Version ${version} is new. Run "node ops/phones.js native --write" to remember its native part.`
  return known[version] === now
    ? ''
    : `The native part is not the one of version ${version} any more. A fix over the air could crash on the phones, so people need a new app: raise "version" in Frontend-Mobile/app.json, then run "node ops/phones.js native --write".`
}
async function native(write) {
  const known = read('native.json')
  const { version } = read('app.json').expo
  const { hash } = await nativePart()
  if (write && !known[version]) {
    known[version] = hash
    writeFileSync(path.join(app, 'native.json'), JSON.stringify(known, null, 2) + '\n')
  }
  const problem = nativeProblem(known, version, hash)
  if (problem) throw stop(problem)
  console.log(`The native part is the one of version ${version}.`)
  return version
}

// ---- What is sent

/** Looks into the finished files, before anybody gets them. An app without the address could not reach its server. */
function checkFiles(folder, server) {
  const inside = readdirSync(folder, { recursive: true, withFileTypes: true })
  const code = inside.filter((file) => file.isFile() && /\.(?:hbc|js)$/.test(file.name))
  if (!code.length) throw stop('There is no code in ' + folder + '.')
  for (const { parentPath, name } of code)
    if (!readFileSync(path.join(parentPath, name)).includes(server))
      throw stop(`${name} does not have the address of the server in it. Nothing was sent.`)
}

const takenBack = 'Taken back. '
/** The words are in quotes, with who and when behind them. */
const wordsOf = ({ message }) => String(message).replace(/^"(.*)" \(.*$/s, '$1')
const isBack = (group) => wordsOf(group).startsWith(takenBack)
/**
 * What phones run now and what was there before it, as a list with the newest first. Each "taken back" removes the one
 * before it. When nothing is left, phones run the app as it was installed.
 */
function standing(groups) {
  const stack = []
  for (const group of [...groups].reverse()) {
    if (!isBack(group)) stack.unshift(group)
    else if (stack.shift() && stack.length) stack[0] = { ...stack[0], group: group.group }
  }
  return stack
}

function eas(...args) {
  const { EAS_CLI, EXPO_TOKEN } = process.env
  if (!EAS_CLI || !EXPO_TOKEN) throw stop('This needs EAS_CLI and EXPO_TOKEN. GitHub has both.')
  const options = { cwd: app, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }
  return execFileSync(process.execPath, [EAS_CLI, ...args, '--json', '--non-interactive'], options)
}
/** Expo has a branch of the same name for each channel. Before the first fix there is none. */
function sent(channel, version) {
  const { currentPage } = JSON.parse(
    eas('update:list', '--all', '--runtime-version', version, '--limit', '50')
  )
  return currentPage.filter(({ branch }) => branch === channel)
}
const say = (text) => {
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n')
}

// ---- What GitHub can be told to do

const tasks = {
  native: (flag) => native(flag === '--write'),

  async build() {
    const version = await native()
    const [{ id }] = JSON.parse(eas('build', '--platform', 'android', '--profile', 'production', '--no-wait'))
    const { owner, slug } = read('app.json').expo
    say(`Version ${version} is being built. The page has its build number, and later the file:`)
    say(`https://expo.dev/accounts/${owner}/projects/${slug}/builds/${id}`)
  },

  async try(words) {
    const message = words?.trim()
    if (!message || message.length > 200 || message.startsWith(takenBack.trim()))
      throw stop('Say in one sentence what is new, with 200 letters at most.')
    const version = await native()
    const folder = path.join(app, 'dist')
    if (!existsSync(folder))
      throw stop('Run "npx expo export --platform android --clear" in Frontend-Mobile first.')
    checkFiles(folder, read('src/lib/address.json').server)
    const how = [
      '--skip-bundler',
      '--input-dir',
      'dist',
      '--platform',
      'android',
      '--environment',
      'production',
    ]
    eas('update', '--channel', channels.try, '--message', message, ...how)
    say(`Sent to the phone that gets fixes first, for version ${version}: ${message}`)
    say('Close the app there and open it twice. When it works, run "everyone".')
  },

  everyone() {
    const { version } = read('app.json').expo
    const [newest] = standing(sent(channels.try, version))
    if (!newest) throw stop('There is nothing on the first phone that could go to everybody.')
    // The same files again, not made once more. So everybody gets exactly what was tried.
    const message = wordsOf(newest)
    const to = ['--destination-channel', channels.everyone, '--platform', 'android', '--message', message]
    eas('update:republish', '--group', newest.group, ...to)
    say(`Sent to everybody with version ${version}: ${message}`)
  },

  back(who) {
    const channel = channels[who]
    if (!channel) throw stop('Say from whom: "try" or "everyone".')
    const { version } = read('app.json').expo
    const [now, before] = standing(sent(channel, version))
    if (!now) throw stop('There is nothing to take back. The phones run the app as it was installed.')
    if (before) {
      const to = [
        '--destination-channel',
        channel,
        '--platform',
        'android',
        '--message',
        takenBack + 'Back to the one before.',
      ]
      eas('update:republish', '--group', before.group, ...to)
    } else {
      const what = ['--channel', channel, '--runtime-version', version, '--platform', 'android']
      eas(
        'update:roll-back-to-embedded',
        ...what,
        '--message',
        takenBack + 'Back to the app as it was installed.'
      )
    }
    say(`Taken back: ${wordsOf(now)}`)
    say(
      before
        ? `The phones go back to: ${wordsOf(before)}`
        : 'The phones go back to the app as it was installed.'
    )
  },
}

if (require.main === module) {
  const [task, ...rest] = process.argv.slice(2)
  Promise.resolve()
    .then(() => {
      if (!Object.hasOwn(tasks, task)) throw stop('Choose one of: ' + Object.keys(tasks).join(', '))
      return tasks[task](...rest)
    })
    .catch((error) => {
      process.exitCode = 1
      say(error.public ? error.message : `Expo did not do it: ${error.message}`)
    })
}
module.exports = { checkFiles, nativePart, nativeProblem, standing, tasks }

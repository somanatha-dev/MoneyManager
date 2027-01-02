const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { checkFiles, nativeProblem, standing, tasks, titleOf } = require('./phones')

const root = path.join(__dirname, '..')
const read = (file) => readFileSync(path.join(root, file), 'utf8')
const { version } = JSON.parse(read('Frontend-Mobile/app.json')).expo

test('a new native part needs a new version of the app', () => {
  const known = { '2.0.0': 'one' }
  assert.equal(nativeProblem(known, '2.0.0', 'one'), '')
  assert.match(nativeProblem(known, '2.0.0', 'two'), /people need a new app: raise "version"/)
  assert.match(nativeProblem(known, '2.1.0', 'two'), /Version 2.1.0 is new/)
  assert.ok(JSON.parse(read('Frontend-Mobile/native.json'))[version], 'the version in app.json is remembered')
})

test('files without the address of the server are never sent', (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'money-phones-'))
  t.after(() => rmSync(folder, { recursive: true }))
  assert.throws(() => checkFiles(folder, 'https://a.test'), /There is no code/)
  mkdirSync(path.join(folder, 'js'))
  writeFileSync(
    path.join(folder, 'js/one.hbc'),
    Buffer.from([0, 200, ...Buffer.from('xhttps://a.test\0'), 7])
  )
  checkFiles(folder, 'https://a.test')
  writeFileSync(path.join(folder, 'js/two.hbc'), 'something else')
  assert.throws(() => checkFiles(folder, 'https://a.test'), /two\.hbc does not have the address/)
})

/** An Expo that remembers what it was told. It gives back the newest first, with words around each message. */
function pretendExpo(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'money-expo-'))
  const memory = path.join(folder, 'memory.json')
  writeFileSync(memory, '[]')
  writeFileSync(
    path.join(folder, 'eas.js'),
    `const fs = require('node:fs')
const [task, ...rest] = process.argv.slice(2)
const all = JSON.parse(fs.readFileSync(${JSON.stringify(memory)}, 'utf8'))
const flag = (name) => rest[rest.indexOf('--' + name) + 1]
if (!rest.includes('--json') || !rest.includes('--non-interactive')) throw Error('It would wait for an answer')
if (task === 'update:list') console.log(JSON.stringify({ currentPage: all }))
else {
  const branch = task === 'update:republish' ? flag('destination-channel') : flag('channel')
  if (task === 'update:republish' && !all.some(({ group }) => group === flag('group'))) throw Error('No such group')
  const from = task === 'update:republish' ? all.find(({ group }) => group === flag('group')).files : flag('message')
  const files = task === 'update:roll-back-to-embedded' ? 'as installed' : from
  const message = '"' + flag('message') + '" (just now by somebody)'
  all.unshift({ branch, message, group: 'g' + all.length, files, runtimeVersion: ${JSON.stringify(version)} })
  fs.writeFileSync(${JSON.stringify(memory)}, JSON.stringify(all))
}`
  )
  const before = { ...process.env }
  Object.assign(process.env, { EAS_CLI: path.join(folder, 'eas.js'), EXPO_TOKEN: 'none' })
  delete process.env.GITHUB_STEP_SUMMARY
  const { log } = console
  console.log = () => {}
  t.after(() => {
    console.log = log
    process.env = before
    rmSync(folder, { recursive: true })
  })
  const all = () => JSON.parse(readFileSync(memory, 'utf8'))
  return {
    /** What a task does after the files were made and checked. */
    fix: (words) =>
      writeFileSync(
        memory,
        JSON.stringify([
          {
            branch: 'preview',
            message: `"${words}" (just now by somebody)`,
            group: 'g' + all().length,
            files: words,
          },
          ...all(),
        ])
      ),
    on: (branch) => all().find((group) => group.branch === branch)?.files ?? 'as installed',
  }
}

test('a fix goes to one phone, then to everybody, and back again', (t) => {
  const { fix, on } = pretendExpo(t)
  assert.throws(() => tasks.everyone(), /nothing on the first phone/)
  assert.throws(() => tasks.back('everyone'), /nothing to take back/)
  fix('A (small) "word"')
  assert.deepEqual([on('preview'), on('production')], ['A (small) "word"', 'as installed'])
  tasks.everyone()
  assert.equal(on('production'), 'A (small) "word"')
  fix('Second')
  tasks.everyone()
  fix('Third')
  tasks.everyone()
  assert.equal(on('production'), 'Third')
  // Twice in a row goes back twice, and never forward again to what was wrong.
  tasks.back('everyone')
  assert.equal(on('production'), 'Second')
  tasks.back('everyone')
  assert.equal(on('production'), 'A (small) "word"')
  tasks.back('everyone')
  assert.equal(on('production'), 'as installed')
  assert.throws(() => tasks.back('everyone'), /nothing to take back/)
  // The first phone still has the third one. It is taken back there, and then everybody gets the second.
  assert.equal(on('preview'), 'Third')
  tasks.back('try')
  assert.equal(on('preview'), 'Second')
  tasks.everyone()
  assert.equal(on('production'), 'Second')
  assert.throws(() => tasks.back('somebody'), /from whom/)
})

test('what stands is worked out from everything that was sent', () => {
  const list = (...words) =>
    words.map((message, i) => ({ message: `"${message}" (now by x)`, group: 'g' + i }))
  const back = 'Taken back. Back to the one before.'
  assert.deepEqual(standing([]), [])
  assert.deepEqual(standing(list(back)), [])
  assert.deepEqual(
    standing(list('b', back, back, 'a')).map(({ group }) => group),
    ['g0']
  )
  // The one before was sent once more, so that is the one phones have now.
  assert.deepEqual(
    standing(list(back, 'b', 'a')).map(({ group }) => group),
    ['g0']
  )
})

test('it waits for checks that are still running, and only stops when one is red', async (t) => {
  t.mock.method(console, 'log', () => {})
  const wait = (...answers) => {
    let asked = 0
    const ask = async () => {
      const answer = answers[Math.min(asked++, answers.length - 1)]
      if (answer instanceof Error) throw answer
      return answer
    }
    return tasks.wait({ ask, pause: 1, most: 200 }).then(() => asked)
  }
  assert.equal(await wait('success'), 1)
  // Not there yet, running, and GitHub has hiccups.
  assert.equal(await wait('', '', Error('GitHub says 502'), '', 'success'), 5)
  for (const red of ['failure', 'cancelled', 'timed_out'])
    await assert.rejects(wait('', red), /is red, so nothing/)
  await assert.rejects(wait(''), /did not finish/)
})

test('without words, a fix has the title of what was merged', () => {
  assert.equal(
    titleOf('Merge pull request #26 from a/b\n\nSeveral accounts as circles'),
    'Several accounts as circles'
  )
  assert.equal(titleOf('One word was wrong\n\nAnd more about it.'), 'One word was wrong')
  assert.equal(titleOf('Merge pull request #26 from a/b'), 'Merge pull request #26 from a/b')
})

test('nothing is sent with words that mean something else, and nothing at all without the key', async () => {
  await assert.rejects(tasks.try('Taken back. x'), /in other words/)
  const { EAS_CLI, EXPO_TOKEN } = process.env
  delete process.env.EAS_CLI
  delete process.env.EXPO_TOKEN
  try {
    assert.throws(() => tasks.everyone(), /GitHub has both/)
  } finally {
    Object.assign(process.env, EAS_CLI && { EAS_CLI }, EXPO_TOKEN && { EXPO_TOKEN })
  }
})

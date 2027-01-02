// What must hold on every screen: both themes, every size, hidden amounts, readable text.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { book, boss, desktop, owner, phone, run } from './harness.mjs'

const { createClient } = createRequire(import.meta.url)('../../../Backend/src/db/testStore.js')
const screens = ['Home', 'Activity', 'Plan', 'Reports', 'Bills', 'Profile', 'Ask']
/** The pages of the super admin. */
const control = ['Overview', 'People', 'Controls', 'Health', 'You']
const people = [
  { name: 'Ravi Kumar', email: 'ravi@example.test' },
  { name: 'Meenakshi Sundaram Venkataraman', email: 'meenakshi.sundaram@example.test' },
]
const widths = [320, 360, 390, 430, 560, 699, 700, 820, 959, 960, 1100, 1199, 1200, 1440, 1639, 1640, 1920]

const visit = async (p, name) => {
  await p.evaluate((name) => (location.hash = '#' + name), name)
  await p.reload()
  await p.locator('main').waitFor()
  await p.evaluate(() => document.fonts.ready)
}
const toggle = (p, times = 1) =>
  p.evaluate((times) => {
    for (let i = 0; i < times; i++) dispatchEvent(new KeyboardEvent('keydown', { key: 't', altKey: true }))
  }, times)
const settled = (p) => p.waitForFunction(() => !('recolouring' in document.documentElement.dataset))
const themeOf = (p) => p.evaluate(() => document.documentElement.dataset.theme)
const boxes = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('main *, dialog[open] *')]
      // Pages that were open before are kept ready, out of sight.
      .filter((element) => !element.closest('svg') && element.checkVisibility())
      .map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return [element.tagName, ...[x, y, width, height].map(Math.round)].join(' ')
      })
  )

// Every word and label on screen.
const words = (p, area = 'body') => p.locator(area).last().ariaSnapshot()
const anAmount = /₹\s?[\d,]+\d/

/** Names as long as people really make them: a whole sentence, and one word without a place to break. */
const sentence = 'I bought a top for rs too much at the new shop near the big market'
const oneWord = 'Krishnadevarayanagaravasathigruhanirmanasahakarasangha'
function longNames() {
  const db = book()
  db.cats = db.cats.map((cat, i) => ({ ...cat, name: `${i % 2 ? oneWord : sentence} ${i}` }))
  db.rows = db.rows.map((row, i) =>
    row.note && row.type !== 'salary' ? { ...row, note: i % 2 ? oneWord : sentence } : row
  )
  db.bills = db.bills.map((bill, i) => ({ ...bill, name: `${i % 2 ? sentence : oneWord} ${i}` }))
  db.goals = [sentence, oneWord].map((name, i) => ({
    ...{ id: 'g' + i, name: name.slice(0, 58), target: 5000000, monthly: 100000, saved: 400000 },
  }))
  return db
}

// Runs in the page. Finds text that leaves the button or card it belongs to, or the screen, and text that is cut off
// without the three dots that say so.
function outgrown(root) {
  const found = new Set()
  const isBox = (node) => {
    const { backgroundColor, borderRadius } = getComputedStyle(node)
    const isPainted = !/^rgba\(.*, 0\)$|^transparent$/.test(backgroundColor)
    return node.matches('button, .card, article, dialog') || (isPainted && parseFloat(borderRadius) > 0)
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim()
    const element = walker.currentNode.parentElement
    if (text.length < 9 || element.closest('svg, script, style, .sr-only, .skip')) continue
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    let { left, right, bottom } = range.getBoundingClientRect()
    let box
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const { left: from, right: to, bottom: end } = node.getBoundingClientRect()
      const { overflowX, overflowY, textOverflow, webkitLineClamp } = getComputedStyle(node)
      if (overflowY !== 'visible') {
        if (bottom > end + 3 && webkitLineClamp === 'none' && !['auto', 'scroll'].includes(overflowY))
          found.add(`cut off below: "${text.slice(0, 30)}" in ${node.className || node.tagName}`)
        bottom = Math.min(bottom, end)
      }
      if (overflowX !== 'visible') {
        const isCut = right > to + 1 || left < from - 1
        const says = textOverflow === 'ellipsis' || webkitLineClamp !== 'none' || ['auto', 'scroll'].includes(overflowX)
        if (isCut && !says)
          found.add(`cut off without dots: "${text.slice(0, 30)}" in ${node.className || node.tagName}`)
        ;[left, right] = [Math.max(left, from), Math.min(right, to)]
      }
      if (!box && isBox(node)) box = node
      if (box === node && (left < from - 1 || right > to + 1))
        found.add(`leaves its box: "${text.slice(0, 30)}" in ${node.className || node.tagName}`)
    }
    if (left < -1 || right > innerWidth + 1) found.add(`leaves the screen: "${text.slice(0, 30)}"`)
  }
  return [...found]
}

// Runs in the page, inside `inspect`. Finds words printed over each other, or squeezed so far that
// they break into single letters. Anything floating above the page is left out.
function collisions(root) {
  const floats = '.dock, .toast, .rail, .ai-bar, .bill-card, svg, script, style, .sr-only, .skip'
  const lines = []
  const found = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim()
    const element = walker.currentNode.parentElement
    if (!text || element.closest(floats)) continue
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const size = parseFloat(getComputedStyle(element).fontSize)
    const whole = range.getBoundingClientRect()
    if (whole.height > size * 4 && whole.width < size * 2.5 && text.length > 4) found.push(`squeezed "${text}"`)
    // Words of an ordinary length never have to break. "15k" once stood there as three lines.
    for (const word of walker.currentNode.textContent.matchAll(/[^\s-]{2,12}(?=[\s-]|$)/g)) {
      if (/[^\s-]/.test(walker.currentNode.textContent[word.index - 1] || ' ')) continue
      const part = document.createRange()
      part.setStart(walker.currentNode, word.index)
      part.setEnd(walker.currentNode, word.index + word[0].length)
      const tops = [...part.getClientRects()].filter(({ width }) => width > 0).map(({ top }) => Math.round(top))
      if (new Set(tops).size > 1) found.push(`broken word "${word[0]}" in "${text.slice(0, 30)}"`)
    }
    // What a parent cuts off is not printed, so it cannot collide.
    const cuts = []
    for (let node = element; node && node !== root; node = node.parentElement)
      if (getComputedStyle(node).overflow !== 'visible') cuts.push(node.getBoundingClientRect())
    for (const line of range.getClientRects())
      lines.push({
        text: text.slice(0, 24),
        element,
        left: Math.max(line.left, ...cuts.map((cut) => cut.left)),
        right: Math.min(line.right, ...cuts.map((cut) => cut.right)),
        top: Math.max(line.top + size * 0.3, ...cuts.map((cut) => cut.top)),
        bottom: Math.min(line.bottom - size * 0.3, ...cuts.map((cut) => cut.bottom)),
      })
  }
  lines.forEach((one, i) =>
    lines.slice(i + 1).forEach((two) => {
      if (one.element === two.element) return
      const across = Math.min(one.right, two.right) - Math.max(one.left, two.left)
      const down = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top)
      if (across > 1 && down > 1) found.push(`"${one.text}" over "${two.text}"`)
    })
  )
  return found
}

// Runs in the page. Lists text with too little contrast, and anything wider than its box.
// Backgrounds with a gradient are judged by their hardest colour.
function inspect() {
  const parse = (text) => {
    const [r, g, b, a = 1] = text.match(/[\d.]+/g).map(Number)
    return { r, g, b, a }
  }
  const over = (top, below) => ({
    ...['r', 'g', 'b'].reduce((mix, key) => ({ ...mix, [key]: top[key] * top.a + below[key] * (1 - top.a) }), {}),
    a: 1,
  })
  const light = ({ r, g, b }) => {
    const [x, y, z] = [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * x + 0.7152 * y + 0.0722 * z
  }
  const contrast = (one, two) => {
    const [high, low] = [light(one), light(two)].sort((a, b) => b - a)
    return (high + 0.05) / (low + 0.05)
  }
  const grounds = (element) => {
    let layers = []
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      const colour = parse(style.backgroundColor)
      const stops = (style.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse).filter((stop) => stop.a > 0.98)
      const own = stops.length ? stops : colour.a ? [colour] : []
      if (!own.length) continue
      layers.push(own)
      if (own.every((c) => c.a > 0.98)) break
    }
    if (!layers.length) return [{ r: 255, g: 255, b: 255, a: 1 }]
    return layers.reverse().reduce((below, own) => own.flatMap((top) => below.map((base) => over(top, base))))
  }
  const problems = []
  const root = document.querySelector('dialog[open]') || document.body
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim()
    const element = walker.currentNode.parentElement
    if (!text || element.closest('svg, script, style, .sr-only, .skip, [disabled], [aria-hidden=true]')) continue
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
    const style = getComputedStyle(element)
    const size = parseFloat(style.fontSize)
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
    const worst = Math.min(...grounds(element).map((ground) => contrast(over(parse(style.color), ground), ground)))
    if (worst < (large ? 3 : 4.5)) problems.push(`contrast ${worst.toFixed(2)} "${text.slice(0, 30)}"`)
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const box = range.getBoundingClientRect()
    const hides = style.overflow !== 'visible' || style.textOverflow === 'ellipsis'
    if (!hides && (box.right > innerWidth + 1 || box.left < -1)) problems.push(`off screen "${text.slice(0, 30)}"`)
  }
  problems.push(...collisions(root))
  if (document.documentElement.scrollWidth > innerWidth) problems.push('page scrolls sideways')
  for (const button of root.querySelectorAll('button, a, input, select, textarea, [role=slider]')) {
    if (!button.checkVisibility({ visibilityProperty: true })) continue
    const name = button.getAttribute('aria-label') || button.labels?.[0]?.textContent || button.textContent
    if (!name.trim()) problems.push('no name: ' + button.outerHTML.slice(0, 80))
  }
  return problems
}

const look = (p) => p.evaluate(`(() => { ${collisions}; ${inspect}; return inspect() })()`)

/** Looks at the page in every width, and gives back what is wrong. */
async function lookEverywhere(p, name) {
  const found = []
  for (const width of widths) {
    await p.setViewportSize({ width, height: 860 })
    for (const problem of await look(p)) found.push(name + ' ' + width + ' ' + problem)
  }
  return found
}
/** Something broke, so that there is something to read. */
async function somethingBroke({ server, p }) {
  const client = createClient(server.config)
  await client('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  const what = "TypeError: Cannot read properties of undefined (reading 'rows')"
  const place = ['at total (index.android.bundle:1:2345)', 'at draw (index.android.bundle:1:99)']
  await client('reports', { kind: 'crash', what, place, screen: 'Reports, entry' }, { status: 202 })
  await p.reload()
  await p.locator('main').waitFor()
}
const everySize = (screen, options = {}) => ({
  hash: '#' + screen,
  people,
  ...options,
  async run({ p, server }) {
    if (options.as) await somethingBroke({ p, server })
    // Everything that is asked for is there.
    await p.waitForLoadState('networkidle')
    assert.deepEqual((await lookEverywhere(p, screen)).slice(0, 12), [])
  },
})

const sheets = {
  add: ['Home', 'Add an entry'],
  dial: ['Home', 'How it works'],
  search: ['Activity', 'Search'],
  month: ['Activity', /change month/],
  limit: ['Plan', /^Everyday/],
  salary: ['Plan', 'Salary'],
  loan: ['Plan', /left to pay/],
  pay: ['Bills', 'Mark as paid'],
  edit: ['Bills', 'Edit'],
  history: ['Bills', 'History'],
  bill: ['Bills', 'Add a bill'],
  password: ['Profile', /^Password/],
  devices: ['Profile', /^Your devices/],
  privacy: ['Profile', /^Your privacy/],
  leave: ['Profile', /^Delete my account/],
  export: ['Profile', /^Export/],
  categories: ['Profile', /^Categories/],
  backup: ['Profile', /^Backup/],
  review: ['Home', /^₹1,000$/, '.home-today'],
}
const controlSheets = {
  invite: ['People', 'Create account'],
  all: ['People', 'Changes'],
  person: ['People', /./, '.person:visible'],
  // The last word is tapped in the sheet that opens first.
  used: ['People', /^Asha Rao/, '.people-list', /^Forgotten password/],
  details: ['People', /./, '.person:visible', /^Details/],
  newPassword: ['People', /^Ravi Kumar/, '.people-list', /^New password/],
  changes: ['People', /./, '.person:visible', /^Changes/],
  remove: ['People', /./, '.person:visible', 'Delete account'],
  reports: ['Health', 'Open', '.profile-reports'],
  report: ['Health', /^Asha Rao/, '.profile-reports'],
  me: ['You', 'Edit'],
  password: ['You', /^Password/],
  devices: ['You', /^Your devices/],
  recoveryCodes: ['You', /^Recovery codes/],
  privacy: ['You', /^Your privacy/],
}
const sheetLooks = (size, sheets, options = {}) => ({
  size,
  people,
  ...options,
  async run({ p, server, click, tap, sheet, closed }) {
    if (options.as) await somethingBroke({ p, server })
    const found = []
    for (const [name, [screen, opener, area, inner]] of Object.entries(sheets)) {
      if (!p.url().endsWith('#' + screen)) await visit(p, screen)
      await click(opener, p.locator(area || 'body').first())
      await sheet().waitFor()
      if (inner) await tap(inner)
      for (const problem of await look(p)) found.push(name + ' ' + problem)
      const fits = await sheet().evaluate((dialog) => {
        const { top, bottom } = dialog.getBoundingClientRect()
        const body = dialog.querySelector('.sheet-body')
        return top >= -1 && bottom <= innerHeight + 1 && body.scrollWidth <= body.clientWidth + 1
      })
      if (!fits) found.push(name + ' does not fit')
      if (inner) await tap('Back')
      await p.keyboard.press('Escape')
      await closed()
    }
    assert.deepEqual(found, [])
  },
})

/** Goes to every page in several widths, and opens these sheets, all of them with names of any length. */
const longLook = (screens, sheets, options) => ({
  ledger: longNames(),
  people: [
    { name: sentence.slice(0, 58), email: 'a.very.long.address.that.somebody.really.has@subdomain.example.test' },
    { name: oneWord, email: oneWord.toLowerCase() + '@example.test' },
  ],
  ...options,
  async run({ p, escape, closed }) {
    const found = []
    const look = async (place) => {
      await p.waitForTimeout(250)
      for (const text of await p.evaluate(outgrown, await p.evaluateHandle(() => document.body)))
        found.push(place + ': ' + text)
    }
    for (const width of [320, 390, 760, 1100, 1440]) {
      await p.setViewportSize({ width, height: 900 })
      for (const name of screens) {
        await visit(p, name)
        await look(`${width} ${name}`)
      }
    }
    for (const width of [320, 1440]) {
      await p.setViewportSize({ width, height: 900 })
      for (const [name, button] of sheets) {
        await visit(p, name)
        const target = p.getByRole('button', { name: button }).filter({ visible: true }).first()
        if (!(await target.count())) {
          found.push(`${width} ${name}: no button ${button}`)
          continue
        }
        await target.click()
        await p.locator('dialog[open]').first().waitFor()
        await look(`${width} ${name} ${button}`)
        await escape()
        await closed()
      }
    }
    assert.deepEqual(found, [])
  },
})

run({
  'long-names': longLook(screens, [
    ['Home', /^How it works/],
    ['Home', /^(?:Add|Add an entry)$/],
    ['Profile', /^Categories/],
    ['Profile', /^Edit$/],
    ['Bills', /^Mark as paid/],
    ['Bills', /^History/],
    ['Bills', /^Edit$/],
  ]),
  'long-names-in-control': longLook(
    control,
    [
      ['People', /^Create account/],
      ['People', /^Changes/],
      ['People', /^I bought/],
      ['People', /^Krishna/],
      ['You', /^Edit$/],
    ],
    { as: boss, ledger: null }
  ),

  ...Object.fromEntries(screens.map((screen) => ['every-size-' + screen, everySize(screen)])),
  ...Object.fromEntries(control.map((screen) => ['every-size-' + screen, everySize(screen, { as: boss })])),
  'every-size-Home-with-a-question': {
    ...everySize('Home'),
    async run(page) {
      await page.server.store.users.updateOne({ email: owner.email }, { $unset: { 'prefs.counted': 1 } })
      await page.p.reload()
      await page.see('May we count what you use?')
      await everySize('Home').run(page)
    },
  },
  // One account for both, as before version 3.
  'every-size-Profile-of-both': everySize('Profile', { both: true }),
  'every-size-People-of-both': everySize('People', { both: true }),
  'sheets-small': sheetLooks({ width: 320, height: 640 }, sheets),
  'sheets-phone': sheetLooks(phone, sheets),
  'sheets-desktop': sheetLooks(desktop, sheets),
  'control-sheets-small': sheetLooks({ width: 320, height: 640 }, controlSheets, { as: boss }),
  'control-sheets-phone': sheetLooks(phone, controlSheets, { as: boss }),
  'control-sheets-desktop': sheetLooks(desktop, controlSheets, { as: boss }),

  // Someone new sees empty pages first, and they have to look right as well.
  'every-size-of-a-new-account': {
    ledger: null,
    async run({ p, tap, closed }) {
      await tap('Fill this in later')
      await closed()
      const found = []
      for (const screen of ['Home', 'Activity', 'Plan', 'Reports', 'Bills', 'Profile']) {
        await visit(p, screen)
        found.push(...(await lookEverywhere(p, screen)))
      }
      await p.route('**/api/**', (route) => route.abort())
      await p.reload()
      await p.locator('.trouble').waitFor()
      found.push(...(await lookEverywhere(p, 'Not connected')))
      assert.ok((await p.locator('.trouble svg').boundingBox()).width < 100)
      assert.deepEqual(found.slice(0, 12), [])
    },
  },

  // Hidden means hidden: nothing on screen, in labels or in messages may show an amount.
  'hidden-amounts': {
    prefs: { hidden: true },
    async run({ p, click, sheet, see }) {
      for (const screen of screens) {
        await visit(p, screen)
        assert.doesNotMatch(await words(p), anAmount, screen)
      }
      await visit(p, 'Bills')
      await click('Mark as paid')
      await see('This needs your amounts on screen.')
      await click('Keep hidden')
      await visit(p, 'Home')
      await click('Add an entry')
      assert.equal(await sheet().getByLabel('Amount', { exact: true }).getAttribute('type'), 'password')
      await sheet().getByLabel('Amount', { exact: true }).fill('4321')
      await sheet().locator('.top-categories button').first().click()
      assert.doesNotMatch(await words(p, 'dialog[open]'), anAmount)
      await p.locator('.key.save').click()
      await see('••••')
      assert.doesNotMatch(await p.locator('body').innerText(), /4,?321/)
    },
  },

  'hidden-amounts-on-a-desktop': {
    prefs: { hidden: true },
    size: desktop,
    async run({ p }) {
      for (const screen of screens) {
        await visit(p, screen)
        assert.doesNotMatch(await words(p), anAmount, screen)
      }
    },
  },

  'theme-keeps-the-form': {
    motion: 'no-preference',
    async run({ p, click, fill, sheet, theme, local, load }) {
      await click('Add an entry')
      await fill('Amount', '557')
      await sheet().locator('.top-categories button').nth(1).click()
      await fill('Note', 'Carrots')
      await p.waitForTimeout(500)
      const [before, active] = [await boxes(p), await p.evaluate(() => document.activeElement.ariaLabel)]
      await toggle(p)
      await settled(p)
      assert.notEqual(await themeOf(p), theme)
      await p.waitForTimeout(100)
      assert.deepEqual(await boxes(p), before)
      assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), active)
      assert.equal(await sheet().getByLabel('Note').inputValue(), 'Carrots')
      await toggle(p, 5)
      await settled(p)
      assert.equal(await themeOf(p), theme)
      assert.equal((await local('preferences')).theme, theme)
      assert.equal((await load()).rows.length, book().rows.length)
    },
  },

  'theme-keeps-the-layout': {
    size: desktop,
    async run({ p }) {
      for (const screen of screens) {
        await visit(p, screen)
        // Whether AI is on is the last thing to arrive.
        await p.waitForLoadState('networkidle')
        const before = await boxes(p)
        await toggle(p)
        await settled(p)
        assert.deepEqual(await boxes(p), before, screen)
      }
    },
  },

  // The saved theme is painted before the app itself has loaded.
  'theme-first-paint': {
    async run({ p, theme }) {
      const bundle = /\/(?:src\/main\.jsx|assets\/index-[^/]+\.js)(?:\?.*)?$/
      let release
      const held = new Promise((done) => (release = done))
      await p.route(bundle, async (route) => {
        await held
        await route.continue()
      })
      const requested = p.waitForRequest(bundle)
      let early
      try {
        await p.reload({ waitUntil: 'commit' })
        await requested
        await p.waitForFunction(() => document.body && !document.querySelector('main'))
        early = await p.evaluate(() => [
          document.documentElement.dataset.theme,
          getComputedStyle(document.documentElement).backgroundColor,
        ])
      } finally {
        release()
      }
      await p.locator('main').waitFor()
      const canvas = { light: 'rgb(233, 239, 246)', dark: 'rgb(13, 11, 16)' }
      assert.deepEqual(early, [theme, canvas[theme]])
      assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), canvas[theme])
    },
  },

  'hiding-stops-the-theme-change': {
    motion: 'no-preference',
    size: desktop,
    async run({ p, click }) {
      await toggle(p)
      await p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'h', altKey: true })))
      await settled(p)
      assert.doesNotMatch(await words(p, 'main'), anAmount)
      await click('Show amounts')
      await p.locator('main[data-private=false]').waitFor()
    },
  },
})

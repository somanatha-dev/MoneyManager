// Accounts: getting in, a forgotten password, and what the super admin can do with other people.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { boss, desktop, owner, patience, phone, run } from './harness.mjs'

const require = createRequire(import.meta.url)
const { createMessages } = require('../../../Backend/src/services/messages.js')
const { createClient, join } = require('../../../Backend/src/db/testStore.js')
const { makeSuperAdmin } = require('../../../Backend/src/services/identity.js')

const password = 'Test-' + randomUUID()
const second = { name: 'Bela Shah', email: 'bela@example.test' }
const member = { name: 'Mira Nair', email: 'mira@example.test', phone: '9876543210' }

/** The super admin on another device, who has made an account for `person` that is in use since then. */
async function elsewhereTheBoss({ server }, person) {
  const control = createClient(server.config)
  await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
  const { people } = (await control('admin/people')).data
  const { id } =
    people.find(({ email }) => email === person.email) ?? (await join(control, createClient(server.config), person))
  return {
    id,
    async ask(email) {
      const { revision } = (await control('admin/people/' + id)).data
      await control(`admin/people/${id}/address`, { email }, { method: 'PUT', version: revision })
    },
  }
}

/** Every amount goes wrong from now on, and hiding them and showing them again draws them all. */
async function breakIt(p) {
  await p.evaluate(() => {
    Math.round = () => undefined.rows
  })
  await p.keyboard.press('Alt+h')
  await p.keyboard.press('Alt+h')
}

/** A second browser, where nobody is signed in. */
async function elsewhere({ context, origin }) {
  const other = await context.browser().newContext({ viewport: phone, reducedMotion: 'reduce' })
  const p = await other.newPage()
  p.setDefaultTimeout(patience)
  await p.goto(origin + '/account/login')
  return {
    p,
    async signIn(email, secret) {
      await p.getByLabel('Email').fill(email)
      await p.getByLabel('Password', { exact: true }).fill(secret)
      await p.getByRole('button', { name: 'Sign in' }).click()
    },
    close: () => other.close(),
  }
}

/** Sends real emails to the pretend inbox of `npm.cmd run db`. Gives the last one for an address, and deletes it there. */
function pretendInbox({ config, store }) {
  const inbox = 'http://127.0.0.1:8025/api/v1/'
  const local = { SMTP_URL: 'smtp://127.0.0.1:1025', MAIL_FROM: 'MoneyManager <no-reply@money.test>' }
  Object.assign(config, createMessages(local, { store }))
  return async (address) => {
    const find = async () =>
      (await (await fetch(inbox + 'search?query=' + encodeURIComponent('to:' + address))).json()).messages
    let found = []
    for (let i = 0; i < 100 && !found.length; i++) {
      found = await find()
      if (!found.length) await new Promise((done) => setTimeout(done, 100))
    }
    assert.equal(found.length, 1, 'one email')
    const { Text, HTML, Subject } = await (await fetch(inbox + 'message/' + found[0].ID)).json()
    await fetch(inbox + 'messages', { method: 'DELETE', body: JSON.stringify({ IDs: [found[0].ID] }) })
    assert.equal(HTML, '')
    return { text: Text, subject: Subject }
  }
}
const lastCode = async ({ p, server }, before) => {
  for (let i = 0; i < 60 && server.messages.length === before; i++) await p.waitForTimeout(50)
  return server.messages.at(-1).code
}

run({
  'super-admin': {
    size: desktop,
    as: boss,
    hash: '#People',
    people: [second, member],
    async run(page) {
      const { p, click, tap, fill, sheet, see, closed, ask } = page
      const people = async () => (await ask('/admin/people')).people
      const find = async (email) => (await people()).find((person) => person.email === email)
      await see('Bela Shah')
      await see('Mira Nair')
      // A new account: checked first, then its password is shown once.
      await click('Create account')
      await fill('Name', 'Test Person')
      await fill('Email', 'nope')
      await tap('Create account')
      await sheet().getByText('Enter an email like').waitFor()
      await fill('Email', member.email)
      await tap('Create account')
      await sheet().getByText('Someone already uses that email.').waitFor()
      await fill('Email', 'test@example.com')
      await fill('Mobile number', '12345')
      await tap('Create account')
      await sheet().getByText('ten digits').waitFor()
      await fill('Mobile number', '+91 90000 00009')
      await tap('Create account')
      await sheet().getByText('Test’s account is ready').waitFor()
      const given = await sheet().locator('.given dd').last().innerText()
      assert.match(given, /^[a-z]+-[a-z]+-\d{4}$/)
      await tap('Done')
      await closed()
      const made = await find('test@example.com')
      assert.deepEqual([made.role, made.phone, made.invited], ['Member', '9000000009', true])
      const row = (name) => p.locator('.person:visible', { hasText: name })
      await row('Test Person').getByText('Has not signed in yet').waitFor()

      // Switching sign-in off shows at once, and Undo takes it back.
      const access = p.getByRole('switch', { name: 'Test Person can sign in' }).filter({ visible: true })
      await access.click()
      assert.equal(await access.getAttribute('aria-checked'), 'false')
      await see('can no longer sign in')
      await click('Undo')
      await p.waitForFunction(() => !document.querySelector('.toast'))
      assert.equal((await find('test@example.com')).on, true)

      await click(/^Test Person/)
      await tap(/^Details/)
      await fill('Name', 'Renamed Person')
      await fill('Email', 'renamed@example.com')
      await tap('Save')
      await sheet().getByRole('switch', { name: 'Renamed can sign in' }).waitFor()
      const changed = await find('renamed@example.com')
      assert.equal(changed.name, 'Renamed Person')

      // A password that the super admin types works once, and only to choose another one.
      await tap(/^New password/)
      await tap('Type the password myself')
      await fill('Password', 'short')
      await tap('Set this password')
      await sheet().getByText('at least eight').waitFor()
      await fill('Password', 'from-the-boss')
      await tap('Set this password')
      await sheet().getByText('Renamed has a new password').waitFor()
      await tap('Done')
      const other = await elsewhere(page)
      await other.signIn('renamed@example.com', given)
      await other.p.getByText('incorrect').waitFor()
      await other.signIn('renamed@example.com', 'from-the-boss')
      await other.p.getByText('Choose your own password').waitFor()

      await tap(/^Changes/)
      await sheet().getByText('New password given').waitFor()
      await sheet().getByText('Account created').waitFor()
      await tap('Back')

      // Deleting asks first, signs them out, and can be taken back.
      await tap('Delete account')
      await sheet().getByText('You can restore the account for 30 days').waitFor()
      await tap('Delete account')
      await closed()
      await see('account is deleted')
      await other.p.goto(page.origin + '/')
      await other.p.waitForURL('**/account/login**')
      await other.close()
      await row('Renamed Person').getByText('Erased on').waitFor()
      await click('Undo')
      await see('account is back')
      assert.equal((await find('renamed@example.com')).erasedOn, undefined)
      await click(/^Renamed Person/)
      await tap('Delete account')
      await tap('Delete account')
      await closed()
      await click(/^Renamed Person/)
      await tap('Erase it now')
      await sheet().getByText('Nobody can bring it back').waitFor()
      await tap('Erase for good')
      await closed()
      await see('Everything is erased.')
      assert.equal(await find('renamed@example.com'), undefined)
      assert.equal(await row('Renamed Person').count(), 0)

      await click('Changes')
      await sheet().getByText('Erased for good').waitFor()
      await sheet().getByText('A deleted account').first().waitFor()
    },
  },

  // Once somebody uses their account, nobody else chooses its password or its address.
  'account-in-use': {
    size: desktop,
    as: boss,
    hash: '#People',
    async run(page) {
      const { p, click, tap, fill, sheet, see, closed, ask } = page
      const { id } = await elsewhereTheBoss(page, { ...member, password })
      const mira = async () => (await ask('/admin/people')).people.find((person) => person.id === id)
      await p.reload()
      await click(/^Mira Nair/)
      await tap(/^Forgotten password/)
      await sheet().getByText('Nobody has confirmed mira@example.test yet').waitFor()
      assert.equal(await sheet().getByRole('textbox').count(), 0, 'nothing to type a password into')
      await tap('Let codes go there')
      await sheet().getByText('Codes shall go to this address').waitFor()
      await sheet().getByText('Waits for a yes from Mira.').waitFor()
      await tap('Take back')
      await sheet().getByText('Waits for a yes from Mira.').waitFor({ state: 'detached' })
      assert.equal((await mira()).moving, undefined)

      await tap(/^Details/)
      await sheet().getByText('Mira has to say yes to a new address').waitFor()
      await fill('Email', 'mira.new@example.test')
      await tap('Save')
      await sheet().locator('.waits', { hasText: 'mira.new@example.test' }).waitFor()
      await sheet().getByText('mira@example.test', { exact: true }).waitFor({ state: 'detached' })
      const { email, moving } = await mira()
      assert.deepEqual([email, moving.email], [member.email, 'mira.new@example.test'])
      await tap(/^Changes/)
      await sheet().getByText('New email address entered').first().waitFor()
      await p.keyboard.press('Escape')
      await p.keyboard.press('Escape')
      await closed()
      await see('New address waits for a yes')
    },
  },

  'new-address': {
    as: { ...member, password },
    async run(page) {
      const { p, click, tap, sheet, see, gone, closed, ask } = page
      await tap('Fill this in later')
      await closed()
      const control = await elsewhereTheBoss(page, member)
      await control.ask('mira.new@example.test')
      await p.reload()
      if (await sheet().count()) await tap('Fill this in later')
      await closed()
      await see('Is this your new email address?')
      // It has a place of its own on every screen, and pushes nothing out of shape.
      for (const width of [320, 390, 820, 1024, 1440]) {
        await p.setViewportSize({ width, height: 844 })
        const [card, hero] = await Promise.all(
          ['.address-card', '.home-hero'].map((name) => p.locator(name).filter({ visible: true }).boundingBox())
        )
        const apart = card.y + card.height <= hero.y || hero.y + hero.height <= card.y + 1
        const seen = width < 960 || card.y < hero.y
        assert.ok(apart && seen && hero.width > 300 && card.width > 280, `${width}: ${JSON.stringify({ card, hero })}`)
      }
      await p.setViewportSize(phone)
      await click('Answer')
      await sheet().getByText('no longer with mira@example.test').waitFor()
      await tap('No, stop it')
      await see('Everything stays as it was.')
      await gone('Is this your new email address?')
      assert.deepEqual((await ask('/me')).moving, undefined)

      await control.ask('mira.new@example.test')
      await p.goto(page.origin + '/#Profile')
      await p.reload()
      if (await sheet().count()) await tap('Fill this in later')
      await closed()
      await click(/^Is this your new email address/)
      await tap('Yes, it’s mine')
      await see('Your email address is saved.')
      await closed()
      await see('mira.new@example.test')
      const me = await ask('/me')
      assert.deepEqual([me.email, me.verified], ['mira.new@example.test', true])

      // Everything that was done with the account can be looked up.
      await click(/^Your privacy/)
      await tap(/^What was done with your account/)
      await sheet().getByText('New email address entered').first().waitFor()
      await sheet().getByText('Account created').waitFor()
      assert.doesNotMatch(await sheet().innerText(), /by you|Kavya/)
    },
  },

  // It has pages of its own, and nothing of it is about money.
  'control-centre': {
    as: boss,
    people: [second, member],
    async run({ p, click, tap, fill, go, sheet, see, closed, server, theme, ask }) {
      // The address said "Home", which is not there.
      const page = () => p.locator('.app').getAttribute('data-page')
      const noMoney = async () =>
        assert.doesNotMatch(await p.locator('body').innerText(), /₹|\b(?:Home|Activity|Plan|Reports|Payday)\b/)
      assert.equal(await page(), 'People')
      assert.equal(await p.title(), 'Super admin · MoneyManager')
      await see('Super admin')
      await see('3 can sign in')
      await noMoney()
      assert.deepEqual(await p.locator('nav:visible button').allInnerTexts(), ['People', 'Health', 'You'])
      // No key opens a form for money, and no form asks for a start.
      for (const key of ['n', '/', 'h']) await p.keyboard.press(key)
      assert.equal(await sheet().count(), 0)

      server.config.email = () => 'failing'
      await go('Health')
      await see('No emails can be sent')
      await see('None can be sent right now')
      await see(/of 512 MB used/)
      await see('Nothing has gone wrong so far.')
      await noMoney()
      await go('You')
      await see('There is no money in this account')
      assert.equal(await p.getByRole('button', { name: /Delete my account|Starting plan|Assistant|Hide ₹/ }).count(), 0)
      await click('Edit')
      await fill('Name', 'Kavya M')
      await tap('Save')
      await closed()
      await see('Kavya M')
      // The theme is the one of this browser, in other colours.
      const canvas = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor)
      const before = await canvas()
      assert.ok(!['rgb(233, 239, 246)', 'rgb(13, 11, 16)'].includes(before))
      await click(theme === 'dark' ? 'Light' : 'Dark')
      await p.waitForFunction((old) => document.documentElement.dataset.theme !== old, theme)
      assert.notEqual(await canvas(), before)

      // Back leads through the pages, and a page stays after a reload.
      await p.goBack()
      assert.equal(await page(), 'Health')
      await p.reload()
      await p.locator('.app').waitFor()
      assert.equal(await page(), 'Health')
      await go('You')
      await click('Sign out')
      await p.waitForURL('**/account/login')
      assert.equal(await server.store.ledgers.countDocuments({}), 1, 'only the one of the owner')
      assert.equal(await ask('/me'), undefined)
    },
  },

  // Before version 3 one account did both. It goes on, says how to separate the two, and then they are apart.
  'one-account-for-both': {
    both: true,
    people: [member],
    async run(page) {
      const { p, see, gone, go, click, load, server, become } = page
      const entries = (await load()).rows.length
      await go('Reports')
      await p.goto(page.origin + '/#Profile')
      await p.reload()
      await see('Give your money its own account')
      await p.getByRole('button', { name: 'Create my account' }).waitFor()
      await see('Error reports')
      await click(/^See all/)
      await see('Mira Nair')
      assert.equal(await p.locator('.control-head').count(), 0)
      const { name, email, phone, password } = boss
      await makeSuperAdmin(server.store, { name, email, phone, password })
      // Somebody did it on the server, with the command for emergencies. This browser goes on with the money, and with nothing else.
      await p.reload()
      await p.locator('.app[data-page="Profile"]').waitFor()
      for (const text of ['Give your money its own account', 'Create account', 'Mira Nair']) await gone(text)
      assert.equal(await p.locator('.profile-reports').count(), 0)
      assert.equal((await load()).rows.length, entries)
      await become(boss)
      await see('Super admin')
      await see('Mira Nair')
      await see('Asha Rao')
    },
  },

  member: {
    as: { ...member, password },
    hash: '#People',
    ledger: null,
    async run({ p, tap, closed, see }) {
      await tap('Fill this in later')
      await closed()
      await see('Mira Nair')
      assert.equal(await p.locator('.app').getAttribute('data-page'), 'Profile')
      assert.equal(await p.getByText('Create account').count(), 0)
      assert.equal((await p.request.get('/api/v1/admin/people').catch(() => null))?.status() ?? 403, 403)
    },
  },

  // A lost phone is signed out from here, and shows nothing more.
  devices: {
    hash: '#Profile',
    async run(page) {
      const { p, click, tap, sheet, see, closed, server, origin } = page
      const others = [await elsewhere(page), await elsewhere(page), await elsewhere(page)]
      for (const other of others) {
        await other.signIn(owner.email, owner.password)
        await other.p.locator('.app').waitFor()
      }
      // The one that signed in last.
      const last = { sort: { _id: -1 } }
      await server.store.devices.findOneAndUpdate({ name: /Chrome/ }, { $set: { name: 'Lost phone' } }, last)
      await click(/^Your devices/)
      await sheet().getByText('This browser, in use now').waitFor()
      // This one, the three others, and the phone that prepared this check.
      assert.equal(await sheet().locator('.row').count(), 5)
      await tap('Sign out Lost phone')
      // It asks once more, and can still be left alone.
      await tap('Keep it')
      await tap('Sign out Lost phone')
      await sheet().getByText('Sign out Lost phone? It needs your password to come back.').waitFor()
      await tap('Yes, sign out')
      await sheet().getByText('Lost phone', { exact: true }).waitFor({ state: 'detached' })
      const lost = others.at(-1).p
      await lost.goto(origin + '/')
      await lost.waitForURL('**/account/login')
      assert.equal(await sheet().locator('.row').count(), 4)
      await tap('Sign out all others')
      await tap('Yes, sign out')
      await p.waitForFunction(() => document.querySelectorAll('dialog[open] .row').length === 1)
      await others[0].p.goto(origin + '/')
      await others[0].p.waitForURL('**/account/login')
      await p.keyboard.press('Escape')
      await closed()
      await see('All other devices are signed out.')
      // This one stays, also after a reload.
      await p.reload()
      await p.locator('.app').waitFor()
      for (const other of others) await other.close()
    },
  },

  // The page of somebody breaks. The super admin reads what happened, and nothing about money.
  'a-crash-and-its-report': {
    async run(page) {
      const { p, click, tap, go, sheet, see, closed, server, errors, become } = page
      await click('Reports')
      await breakIt(p)
      await see('Something went wrong')
      await see('Your entries are safe')
      await p.getByLabel(/What did you do just before/).fill('I spent ₹4,500 and tapped on Reports')
      await click('Send')
      await see('Sent. Thank you.')
      // The error is on purpose. Anything else would still count.
      assert.ok(errors.length && errors.every((text) => /reading 'rows'/.test(text)), errors.join())
      errors.length = 0
      const [stored, ...rest] = await server.store.reports.find().lean()
      assert.equal(rest.length, 0)
      assert.deepEqual(
        [stored.kind, stored.source, stored.count, stored.what, stored.screen, stored.device, stored.note],
        [
          ...['crash', 'website', 1, "TypeError: Cannot read properties of undefined (reading 'rows')", 'Reports'],
          ...['Chrome on Windows', 'I spent # and tapped on Reports'].map((text) =>
            text.replace('Windows', process.platform === 'win32' ? 'Windows' : 'Linux')
          ),
        ]
      )
      // The website is squeezed together, and the report still names the real files.
      assert.ok(
        stored.place.some((step) => /^(?:\w+ \()?(?:features|domain|components|app)\/[\w/.]+\.jsx?:\d+/.test(step)),
        stored.place.join()
      )

      server.config.email = () => 'ok'
      await become(boss)
      await go('Health')
      await see('1 new error report')
      const card = p.locator('.profile-reports')
      await card.getByText('1 new').waitFor()
      await click(/^Asha Rao/, card)
      await sheet().getByText('I spent # and tapped on Reports').waitFor()
      await sheet().getByText('The way to the mistake').click()
      await tap('Solved')
      await closed()
      await see('Solved. If it comes back')
      await card.getByText('1 new').waitFor({ state: 'detached' })
      await click('Open', card)
      await sheet()
        .getByText(/^Solved, /)
        .waitFor()
      await sheet()
        .getByText(/of 512 MB used/)
        .waitFor()
      await tap(/^Asha Rao/)
      await tap('Delete')
      await tap('Keep it')
      await tap('Delete')
      await tap('Yes, delete')
      await sheet().getByText('Nothing has gone wrong so far.').waitFor()
      assert.equal(await server.store.reports.countDocuments({}), 0)
    },
  },

  // Two files of the same time, which count once, and what is left of the week.
  export: {
    hash: '#Profile',
    async run({ p, click, tap, sheet, see, server }) {
      const save = async () => {
        const [download] = await Promise.all([p.waitForEvent('download'), tap('Make the file')])
        const file = await readFile(await download.path())
        return [download.suggestedFilename(), file]
      }
      await click(/^Export/)
      await sheet().getByText('2 of 2 left this week.').waitFor()
      const [name, pdf] = await save()
      assert.match(name, /^moneymanager-\d{4}-\d\d-01-to-\d{4}-\d\d-\d\d\.pdf$/)
      assert.equal(pdf.toString('latin1', 0, 5), '%PDF-')
      await sheet().getByText('It does not count again.').waitFor()
      await tap('Excel')
      await sheet().getByText('Seven sheets').waitFor()
      const [other, excel] = await save()
      assert.match(other, /\.xlsx$/)
      assert.equal(excel.toString('latin1', 0, 2), 'PK')
      await tap('Last month')
      await sheet().getByText('1 of 2 left this week.').waitFor()
      await tap('Other days')
      await sheet().getByLabel('From').fill('2026-12-05')
      await save()
      await tap('This year')
      await sheet().getByText('None left this week.').waitFor()
      assert.ok(await sheet().getByRole('button', { name: 'Make the file' }).isDisabled())
      // An hour later the password is asked for first.
      await server.store.exports.deleteMany({})
      const long = { $set: { created: new Date(Date.now() - 3600000) } }
      await server.store.sessions.collection.updateMany({}, long)
      await p.keyboard.press('Escape')
      await click(/^Export/)
      await sheet().getByText('2 of 2 left this week.').waitFor()
      const [again] = await Promise.all([
        p.waitForEvent('download'),
        tap('Make the file').then(async () => {
          await sheet().getByLabel('Password').fill(owner.password)
          await tap('Continue')
        }),
      ])
      assert.match(again.suggestedFilename(), /\.pdf$/)
      await see('The file is in your downloads.').catch(() => {})
    },
  },

  'reports-switched-off': {
    as: { ...member, password },
    hash: '#Profile',
    ledger: null,
    async run({ p, tap, click, closed, see, sheet, server, errors }) {
      await tap('Fill this in later')
      await closed()
      // Nobody but the super admin has the card.
      assert.equal(await p.locator('.profile-reports').count(), 0)
      await click(/^Your privacy/)
      await sheet().getByText('How to leave').waitFor()
      await sheet().getByRole('switch', { name: 'Send error reports' }).click()
      await p.keyboard.press('Escape')
      await closed()
      assert.equal(await p.getByRole('switch', { name: 'Send error reports' }).getAttribute('aria-checked'), 'false')
      await p.waitForFunction(async () => (await (await fetch('/api/v1/me/preferences')).json()).data.reports === false)
      await breakIt(p)
      await see('Something went wrong')
      await see('If you send this, the person who runs MoneyManager reads it')
      assert.equal(await server.store.reports.countDocuments({}), 0)
      errors.length = 0
    },
  },

  'delete-my-account': {
    as: { ...member, password },
    hash: '#Profile',
    async run(page) {
      const { p, tap, click, fill, sheet, see, server } = page
      const { store, config } = server
      const before = { ...config }
      const readEmail = pretendInbox(server)
      const mira = await store.users.findOne({ email: member.email }).lean()
      // Both themes run side by side, and there is only one inbox.
      const email = `mira-${page.theme}@example.test`
      await store.users.updateOne({ _id: mira._id }, { $set: { verified: true, email } })
      // The entries here are theirs from now on, so that there is something to lose.
      await store.ledgers.updateOne({}, { $set: { owner: mira._id } })
      await p.reload()
      await p.locator('.app').waitFor()
      const other = await elsewhere(page)
      try {
        await other.signIn(email, password)
        await other.p.locator('.app').waitFor()
        await click(/^Delete my account/)
        await sheet().getByText('erased for good').waitFor()
        await sheet().getByText('still hold a copy for up to a year').waitFor()
        // Saving a backup comes back to this page.
        await tap('Save a backup first')
        const file = p.waitForEvent('download')
        await tap(/^Save a file/)
        assert.match((await file).suggestedFilename(), /^moneymanager-.*\.json$/)
        await p.keyboard.press('Escape')
        await sheet().getByText('erased for good').waitFor()
        await fill('Password', 'not-the-password')
        await tap('Delete my account')
        await sheet().getByText('Check your current password.').waitFor()

        // Whoever needs a code to sign in needs one here as well.
        config.needsCode = () => true
        await fill('Password', password)
        await tap('Delete my account')
        await sheet().getByText('m•••@example.test').waitFor()
        const { subject, text } = await readEmail(email)
        assert.equal(subject, 'Your code to delete your account')
        const [, code] = /^ {4}(\d{6})$/m.exec(text)
        await fill('Code', String((Number(code) + 1) % 1000000).padStart(6, '0'))
        await tap('Delete my account')
        await sheet().getByText('That code is wrong or too old').waitFor()
        assert.equal((await store.users.findById(mira._id).lean()).removed, undefined)
        await fill('Code', code)
        await tap('Delete my account')
        await p.waitForURL('**/account/login?closed')
        await see('Your account is deleted. For 30 days the person who runs MoneyManager can bring it back.')
        assert.ok((await store.users.findById(mira._id).lean()).removed)
        assert.match((await readEmail(email)).text, /will be erased for good on \d+ \w+ 20\d\d/)

        // The other browser is out as well, and nobody gets in again.
        await other.p.reload()
        await other.p.waitForURL('**/account/login')
        await other.signIn(email, password)
        await other.p.getByText('Email or password is incorrect.').waitFor()

        // The super admin sees who did it.
        config.needsCode = undefined
        await other.signIn(boss.email, boss.password)
        await other.p.locator('.app').waitFor()
        await other.p.getByText(/^Erased on/).waitFor()
        // The key of the deleted account is still in this browser, so the question says whom it is for.
        const { _id } = await store.users.findOne({ email: boss.email }).lean()
        const asked = { headers: { 'X-Account': String(_id) } }
        const { data } = await (await other.p.request.get(page.origin + '/api/v1/admin/history', asked)).json()
        const { events } = data
        assert.deepEqual([events[0].action, events[0].name], ['left', member.name])
      } finally {
        Object.assign(config, { needsCode: undefined }, before)
        await other.close()
      }
    },
  },

  'first-sign-in': {
    as: null,
    start: '/account/login',
    async run({ p, click, see, server, origin }) {
      // The super admin makes the account somewhere else.
      const control = await p.context().browser().newContext()
      const call = async (path, data) => {
        const { csrf } = (await (await control.request.get(origin + '/api/v1/auth/csrf')).json()).data
        const headers = { Origin: origin, 'X-CSRF-Token': csrf }
        return (await (await control.request.post(origin + '/api/v1' + path, { data, headers })).json()).data
      }
      await call('/auth/sessions', { email: boss.email, password: boss.password })
      const { password: given } = await call('/admin/people', { name: member.name, email: member.email })
      await control.close()

      await see('Welcome back')
      await see('Ask the person who runs MoneyManager for an account')
      await p.getByLabel('Email').fill(member.email)
      await p.getByLabel('Password', { exact: true }).fill(given)
      await click('Sign in')
      await p.waitForURL('**/account/choose')
      // Nothing else opens before that, not even with the address of the app.
      await p.goto(origin + '/#Home')
      await p.waitForURL('**/account/choose')
      const field = p.getByLabel('Password', { exact: true })
      await field.fill('short')
      await click('Save and open the app')
      await see('at least eight')
      await field.fill(given)
      await click('Save and open the app')
      await see('Choose a different password')
      await field.fill(password)
      await click('Save and open the app')
      await p.locator('.app').waitFor()
      await see('Start with your numbers')
      assert.equal(await server.store.users.countDocuments({ temporary: true }), 0)
    },
  },

  // A right password on a new device leads to a code. A known one goes straight in.
  'code-at-sign-in': {
    as: null,
    start: '/account/login',
    async run(page) {
      const { p, click, go, see, server, closed, tap, sheet, errors } = page
      const { config, messages } = server
      const codeFor = () => messages.findLast(({ to, where }) => to === boss.email && where).code
      const signIn = async (tab) => {
        await tab.getByLabel('Email').fill(boss.email)
        await tab.getByLabel('Password', { exact: true }).fill(boss.password)
        await tab.getByRole('button', { name: 'Sign in' }).click()
      }
      const { signInCode } = config
      const said = console.error
      config.needsCode = () => true
      try {
        await signIn(p)
        await see('Enter the code')
        await see('c•••@example.test')
        assert.equal(await p.getByText('Forgot your password?').isVisible(), false)
        assert.equal(await p.getByRole('button', { name: 'Use a recovery code' }).isVisible(), false)
        assert.ok(await p.getByRole('button', { name: /Send a new code in/ }).isDisabled())
        const field = p.getByLabel('Code', { exact: true })
        const right = codeFor()
        await field.fill(String((Number(right) + 1) % 1000000).padStart(6, '0'))
        // It waits for the button, so that nobody is remembered before they could say no.
        await p.waitForTimeout(300)
        assert.equal(await p.getByRole('button', { name: 'Continue' }).filter({ visible: true }).isEnabled(), true)
        await click('Continue')
        await see('wrong or too old')
        await field.fill(right)
        await click('Continue')
        await p.locator('.app').waitFor()

        // Codes for paper, while everything works.
        await go('You')
        await click(/^Recovery codes/)
        await sheet().getByText('You have none yet.').waitFor()
        await tap('Make ten codes')
        await sheet().locator('.paper-codes li').last().waitFor()
        const paper = await sheet().locator('.paper-codes li').allTextContents()
        assert.equal(paper.length, 10)
        const file = await sheet().getByRole('link', { name: 'Save as a file' }).getAttribute('href')
        assert.ok(decodeURIComponent(file).includes(' 1  ' + paper[0]))
        await tap('I have them on paper')
        await closed()
        await click('Sign out')
        await p.waitForURL('**/account/login')

        // This browser was ticked, so it is a known one.
        const count = messages.length
        await signIn(p)
        await p.locator('.app').waitFor()
        assert.equal(messages.length, count)

        // Somewhere else, while no email can be sent.
        config.signInCode = async () => {
          throw Error('down')
        }
        console.error = () => {}
        const other = await elsewhere(page)
        await signIn(other.p)
        await other.p.getByText('The email could not be sent just now.').waitFor()
        await other.p
          .getByLabel(/Remember this browser/)
          .filter({ visible: true })
          .uncheck()
        await other.p.getByRole('button', { name: 'Use a recovery code' }).click()
        await other.p.getByLabel('Recovery code').fill(paper[3].toLowerCase())
        await other.p
          .getByLabel(/Remember this browser/)
          .filter({ visible: true })
          .uncheck()
        await other.p.getByRole('button', { name: 'Continue' }).click()
        await other.p.locator('.app').waitFor()
        // Not remembered, so it is asked again. Each code opens the account once.
        await other.p.context().clearCookies({ name: /^mm_sid/ })
        await other.p.goto(page.origin + '/account/login')
        await signIn(other.p)
        await other.p.getByRole('button', { name: 'Use a recovery code' }).click()
        await other.p.getByLabel('Recovery code').fill(paper[3])
        await other.p.getByRole('button', { name: 'Continue' }).click()
        await other.p.getByText('wrong or too old').waitFor()
        // Ten minutes later the password is asked for once more.
        await server.store.tokens.deleteMany({})
        await other.p.getByLabel('Recovery code').fill(paper[4])
        await other.p.getByRole('button', { name: 'Continue' }).click()
        await other.p.getByText('That took too long. Sign in again.').waitFor()
        await other.p.getByText('Forgot your password?').waitFor()
        await other.close()
        errors.length = 0
      } finally {
        console.error = said
        Object.assign(config, { needsCode: undefined, signInCode })
      }
    },
  },

  'forgot-password': {
    as: null,
    start: '/account/login',
    async run(page) {
      const { p, click, see, server } = page
      const code = p.getByLabel('Code')
      await p.getByLabel('Email').fill(owner.email)
      await click('Forgot your password?').catch(() => p.getByText('Forgot your password?').click())
      await p.waitForURL('**/account/forgot')
      // The address was typed already.
      assert.equal(await p.getByLabel('Email').inputValue(), owner.email)
      const before = server.messages.length
      await click('Send code')
      await see('Enter the code')
      const right = await lastCode(page, before)
      assert.equal(server.messages.at(-1).to, owner.phone)
      const again = p.getByRole('button', { name: /Send a new code/ })
      assert.ok(await again.isDisabled())
      // Letters are left out, and the sixth digit is as good as the button.
      await code.pressSequentially('a' + String((Number(right) + 1) % 1000000).padStart(6, '0'))
      await see('wrong or too old')
      await code.fill(right)
      await see('Choose a new password')
      await p.getByLabel('Password', { exact: true }).fill(password)
      await click('Change password')
      await p.waitForURL('**/account/login?changed')
      await see('Your password is changed.')
      assert.equal(await p.getByLabel('Email').inputValue(), owner.email)
      await p.getByLabel('Password', { exact: true }).fill(owner.password)
      await click('Sign in')
      await see('incorrect')
      await p.getByLabel('Password', { exact: true }).fill(password)
      await click('Sign in')
      await p.locator('.app').waitFor()
      assert.equal(await p.evaluate(() => sessionStorage.getItem('moneymanager:email')), null)
    },
  },

  'email-confirmed-and-used': {
    hash: '#Profile',
    async run({ p, click, fill, tap, see, gone, sheet, server, origin }) {
      const { codes, deliver } = server.config
      const readEmail = pretendInbox(server)
      // Every journey uses the same inbox, so this person has an address of their own.
      const email = 'asha-' + randomUUID() + '@example.test'
      await server.store.users.collection.updateOne({ email: owner.email }, { $set: { email } })
      try {
        await p.reload()
        await see('Email, not confirmed yet')
        await click(/^Confirm your email/)
        await fill('Current password', 'not-the-one')
        await tap('Send the link')
        await see('Check your current password.')
        await fill('Current password', owner.password)
        await tap('Send the link')
        await sheet()
          .getByText('The link is on its way to ' + email)
          .waitFor()
        const link = await readEmail(email)
        assert.equal(link.subject, 'Confirm your email for MoneyManager')
        await p.goto(/^http\S+$/m.exec(link.text)[0])
        // The private part of the link does not stay in the address bar.
        assert.equal(p.url(), origin + '/account/verify')
        await click('Confirm email')
        // Whoever was signed in still is.
        await p.waitForURL('**/#Profile')
        await see(email)
        await gone('Email, not confirmed yet')
        await click('Sign out')
        await p.waitForURL('**/account/login')
        await p.getByText('Forgot your password?').click()
        await see('to the email address in your account')
        await p.getByLabel('Email').fill(email)
        await click('Send code')
        await see('Look into the spam folder too')
        const [, code] = /^ {4}(\d{6})$/m.exec((await readEmail(email)).text)
        await p.getByLabel('Code').fill(code)
        await see('Choose a new password')
        await p.getByLabel('Password', { exact: true }).fill(password)
        await click('Change password')
        await p.waitForURL('**/account/login?changed')
        await p.getByLabel('Password', { exact: true }).fill(password)
        await click('Sign in')
        await p.locator('.app').waitFor()
      } finally {
        Object.assign(server.config, { codes, deliver })
      }
    },
  },

  // Both names lead to this computer, but to a browser they are two different websites.
  'website-moved': {
    size: desktop,
    async run({ p, click, load, server, origin }) {
      const { config } = server
      const here = origin.replace('127.0.0.1', 'localhost')
      await p.route(here + '/**', (route) => route.continue())
      const add = async (text) => {
        const line = p.getByLabel('Add an expense on one line')
        await line.fill(text)
        await line.press('Enter')
      }
      const rows = async () => (await load()).rows.length
      const before = await rows()
      Object.assign(config, { origin: here, oldOrigin: origin })
      try {
        // This page was open during the move. What is typed now must not get lost.
        await add('45 tea')
        assert.equal(await rows(), before + 1)
        await p.reload()
        await p.waitForURL(here + '/account/login')
        await p.getByLabel('Email').fill(owner.email)
        await p.getByLabel('Password', { exact: true }).fill(owner.password)
        await click('Sign in')
        await p.locator('.app').waitFor()
        await add('55 juice')
        const saved = () => server.store.entries.countDocuments({ amount: { $in: [4500n, 5500n] } })
        for (let i = 0; i < 100 && (await saved()) < 2; i++) await p.waitForTimeout(50)
        assert.equal(await saved(), 2)
        // Old bookmarks and links keep working, with everything behind the #.
        await p.goto(origin + '/#Plan')
        await p.locator('.app[data-page="Plan"]').waitFor()
        assert.equal(p.url(), here + '/#Plan')
      } finally {
        Object.assign(config, { origin, oldOrigin: undefined })
      }
    },
  },

  'codes-not-set-up': {
    as: null,
    start: '/account/forgot',
    async run({ p, click, see, server }) {
      const { codes } = server.config
      server.config.codes = undefined
      try {
        await p.getByLabel('Email').fill(owner.email)
        await click('Send code')
        await see('Codes are not set up on this server yet.')
      } finally {
        server.config.codes = codes
      }
    },
  },
})

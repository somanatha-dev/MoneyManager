// Several accounts in one browser, as circles to choose from. Nothing of one may ever show up in another.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { boss, book, desktop, owner, run } from './harness.mjs'

const { createClient, join } = createRequire(import.meta.url)('../../../Backend/src/db/testStore.js')
const shop = { name: 'Corner shop', email: 'shop@example.test', password: 'Test-shop-1234' }
const mine = 'Movie tickets'
/** A ledger for somebody who has none yet, with one entry that nobody else has. */
async function giveLedger(server, person) {
  const client = createClient(server.config)
  await client('auth/sessions', { email: person.email, password: person.password }, { status: 201 })
  const ledger = book()
  ledger.rows = [{ ...ledger.rows.find(({ type }) => type === 'expense'), note: mine }]
  const { data } = await client('imports/validate', { ledger })
  await client('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
}
/** Somebody with an account who has chosen a password already. */
async function joined(server, person) {
  const control = createClient(server.config)
  await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
  await join(control, createClient(server.config), person)
}
/** Only another name after the # would not open the page again. */
async function visit(p, page) {
  await p.goto(new URL('/#' + page, p.url()).href)
  await p.reload()
}
/** Adds an account from Profile, the way somebody does it. */
async function add({ p, click }, person) {
  await visit(p, 'Profile')
  await click('Add account')
  await signIn(p, person)
}
async function signIn(p, { email, password }) {
  await p.locator('h1').waitFor()
  if (await p.locator('#email').isEditable()) await p.locator('#email').fill(email)
  await p.locator('#password').fill(password)
  await p.getByRole('button', { name: 'Sign in', exact: true }).click()
  await p.locator('.app').waitFor()
}
const isOpen = (p, name) =>
  p.waitForFunction((name) => {
    const id = sessionStorage.getItem('moneymanager:open')
    const list = JSON.parse(localStorage.getItem('moneymanager:accounts')) ?? []
    return document.querySelector('.app') && list.find((item) => item.id === id)?.name === name
  }, name)

await run({
  'accounts: a second one comes beside the first, and one press leads from one to the other': {
    hash: '#Profile',
    async run(page) {
      const { p, click, see, server, ask } = page
      await joined(server, shop)
      await giveLedger(server, shop)
      await see('Accounts')
      assert.equal(await p.getByRole('button', { name: 'Asha Rao, open now' }).isDisabled(), true)
      await click('Add account')
      await see('The others stay signed in.')
      assert.equal(await p.locator('#email').inputValue(), '')
      // One press leads back, and nothing has happened.
      await p.getByRole('link', { name: 'Back', exact: true }).click()
      await isOpen(p, 'Asha Rao')

      await add(page, shop)
      await isOpen(p, 'Corner shop')
      assert.equal((await ask('/me')).name, 'Corner shop')
      await visit(p, 'Activity')
      await see(mine)
      await visit(p, 'Profile')
      await see('Switch account')
      await click('Switch to Asha Rao')
      await isOpen(p, 'Asha Rao')
      assert.equal((await ask('/me')).name, 'Asha Rao')
      await visit(p, 'Activity')
      await p.locator('.page-activity').waitFor()
      assert.equal(await p.getByText(mine).count(), 0)
      // Nothing of anybody's money is kept by the browser.
      const kept = await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
      assert.ok(!kept.includes(mine))
    },
  },
  'accounts: a new tab asks which one, and two tabs can show two': {
    size: desktop,
    async run(page) {
      const { p, context, server } = page
      await joined(server, shop)
      await giveLedger(server, shop)
      await add(page, shop)
      const other = await context.newPage()
      await other.goto(server.origin + '/')
      await other.getByText('Choose an account').waitFor()
      // Neither an address nor an amount, because anybody at this computer can see it.
      assert.ok(!/@|₹/.test(await other.locator('body').innerText()))
      await other.getByRole('button', { name: /Asha Rao/ }).click()
      await isOpen(other, 'Asha Rao')
      await isOpen(p, 'Corner shop')
      await p.reload()
      await isOpen(p, 'Corner shop')
      // Signing out of one leaves the other alone, and the one that is left opens by itself.
      await visit(p, 'Profile')
      await page.click('Sign out')
      await isOpen(p, 'Asha Rao')
      await other.reload()
      await isOpen(other, 'Asha Rao')
      const { length } = (await context.cookies()).filter(({ name }) => name.startsWith('mm_sid'))
      assert.equal(length, 1)
    },
  },
  // Long enough to see what happens, and never longer than that.
  'accounts: opening one takes about a second, and nothing of it shows before': {
    async run(page) {
      const { p, server } = page
      await joined(server, shop)
      await giveLedger(server, shop)
      await add(page, shop)
      await p.emulateMedia({ reducedMotion: 'no-preference' })
      await visit(p, 'Profile')
      const begun = Date.now()
      await p.getByRole('button', { name: 'Switch to Asha Rao' }).click()
      await p.locator('#going').getByText('Asha Rao').waitFor()
      await p.locator('.app').waitFor()
      await p.waitForFunction(() => !document.getElementById('going'))
      const time = Date.now() - begun
      assert.ok(time >= 1000 && time < 6000, time + ' ms')
      await isOpen(p, 'Asha Rao')
    },
  },
  'accounts: the super admin is one of the circles': {
    size: desktop,
    async run(page) {
      const { p, click, see } = page
      await add(page, boss)
      await p.locator('.control-head').waitFor()
      await see('Super admin')
      await p.locator('.control-head').getByRole('button', { name: 'Switch account' }).click()
      await see('Choose an account')
      await click(/Asha Rao/)
      await isOpen(p, 'Asha Rao')
      assert.equal(await p.locator('.control-head').count(), 0)
      assert.equal(await p.getByText('Create account').count(), 0)
    },
  },
  'accounts: one that was signed out somewhere else asks for its password': {
    async run(page) {
      const { p, server, see, click } = page
      await joined(server, shop)
      await add(page, shop)
      const { _id } = await server.store.users.findOne({ email: shop.email }).lean()
      await server.store.sessions.deleteMany({ user: _id })
      await p.evaluate(() => sessionStorage.removeItem('moneymanager:open'))
      await p.goto(server.origin + '/?again')
      await click(/Corner shop/)
      await see('Welcome back')
      assert.equal(await p.locator('#email').inputValue(), shop.email)
      await p.getByRole('link', { name: 'Back to the accounts' }).click()
      await see('Choose an account')
      await click(/Corner shop/)
      await see('Welcome back')
      await signIn(p, shop)
      await isOpen(p, 'Corner shop')
    },
  },
  'accounts: the money of the super admin gets an account of its own': {
    both: true,
    hash: '#Profile',
    async run(page) {
      const { p, click, see, tap, fill, server, signedInLongAgo } = page
      await signedInLongAgo()
      await click('Create my account')
      await fill('Email for your own account', owner.email)
      await fill('Password for it', 'My-own-password-1')
      await tap('Create my account')
      await see('The super admin keeps this address.')
      await fill('Name', 'Somnath')
      await fill('Email for your own account', 'somnath@example.test')
      await tap('Create my account')
      // The password of the super admin comes first.
      await p.locator('dialog[open]').last().getByLabel('Password', { exact: true }).fill(owner.password)
      await p.locator('dialog[open]').last().locator('button.primary').click()
      await see('Choose an account')
      await click(/Somnath/)
      await isOpen(p, 'Somnath')
      assert.equal((await server.store.entries.countDocuments()) > 0, true)
      assert.equal(await p.getByText('Create account').count(), 0)
      await visit(p, 'Profile')
      await click(/Switch to Asha Rao, Super admin/)
      await p.locator('.control-head').waitFor()
      const users = await server.store.users.find({}).select('+password').lean()
      assert.deepEqual(users.map(({ role, email }) => [role, email]).sort(), [
        ['Member', 'somnath@example.test'],
        ['Super admin', owner.email],
      ])
    },
  },
})

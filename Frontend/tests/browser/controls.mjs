// What the super admin switches off, limits or suspends, and what the person it is about sees of it.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { shift } from '../../src/domain/model.js'
import { boss, desktop, owner, patience, phone, run } from './harness.mjs'

const password = 'Test-' + randomUUID()
const mira = { name: 'Mira Nair', email: 'mira@example.test', password }
const switchOf = (p, name) => p.getByRole('switch', { name }).filter({ visible: true }).first()

/** Another browser with the sign-in page, for the person it is about. */
async function elsewhere({ context, origin, theme }) {
  const other = await context.browser().newContext({ viewport: phone, reducedMotion: 'reduce', acceptDownloads: true })
  const p = await other.newPage()
  p.setDefaultTimeout(patience)
  if (theme === 'dark')
    await p.addInitScript(() => localStorage.setItem('moneymanager:salary:1:preferences', '{"theme":"dark"}'))
  await p.goto(origin + '/account/login')
  const press = (name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).click()
  return {
    p,
    press,
    see: (text) => p.getByText(text).filter({ visible: true }).first().waitFor(),
    async signIn({ email, password }) {
      await p.getByLabel('Email').fill(email)
      await p.getByLabel('Password', { exact: true }).fill(password)
      await press('Sign in')
    },
    close: () => other.close(),
  }
}

/** Totals of the days before, as if the service had run for a while. */
const before = (store) =>
  store.counts.create(
    Array.from({ length: 20 }, (_, i) => ({
      ...{ _id: shift('2026-12-26', -i), active: 1 + (i % 2), week: 2, month: 2, people: 2 },
      ...{ broke: { crash: i === 4 ? 2 : 0 }, refused: i === 1 ? 3 : 0, speed: { ms50: 90, ms200: 10 } },
      expires: new Date(Date.now() + 1e9),
    }))
  )

run({
  overview: {
    as: boss,
    hash: '#Overview',
    people: [mira],
    async run({ p, see, click, go, server, sheet }) {
      const { store, config } = server
      config.email = () => 'ok'
      await before(store)
      const review = { text: 'It was my brother.', at: new Date() }
      const stopped = { kind: 'suspended', since: new Date(), review }
      await store.users.updateOne({ email: mira.email }, { $set: { stopped, seen: '2026-12-26', invited: false } })
      await p.reload()
      await see('Mira asks for a review')
      await see('2 people in the last 7 days')
      // Nobody said yes, so it says nothing about what they use.
      await see(/Once 5 people have said yes, you see it here. So far nobody has/)
      assert.equal(await p.getByText('Goals').count(), 0)
      const bar = (name) => p.getByRole('button', { name })
      await bar('Friday 25 December, 2 people').click()
      await see('2 people, Friday 25 December')
      assert.equal(await bar(/^Tuesday 1 December, not counted yet/).isDisabled(), true)
      await click('Half a year')
      await bar('This week, 2 people').waitFor()
      await bar(/^Mira asks for a review/).click()
      await sheet().getByText('Used the app yesterday').waitFor()
      await sheet().getByText('It was my brother.').waitFor()
      await click('Close')
      await go('Health')
      await see('In 4 weeks: 2 reports')
      await see('Half of all answers within 0.05 s')
      await bar('Tuesday 22 December, 2 reports').click()
      await see('Tuesday 22 December: 2 reports')
    },
  },

  // Asked once, and the answer can be changed where it is explained.
  'may-it-be-counted': {
    async run({ p, see, click, server, sheet }) {
      const { users } = server.store
      const mine = () => users.findOne({ email: owner.email }).lean()
      await users.updateOne({ email: owner.email }, { $unset: { 'prefs.counted': 1 } })
      await p.reload()
      await see('May we count what you use?')
      await click('Read more')
      await sheet()
        .getByText(/^Nothing, until you say yes. .* entries, bills, .* and the backup/)
        .waitFor()
      assert.equal(await switchOf(p, 'Count what I use').getAttribute('aria-checked'), 'false')
      await click('Close')
      await click('Yes')
      await p.getByText('May we count what you use?').waitFor({ state: 'detached' })
      await p.waitForFunction(async () => {
        const who = sessionStorage.getItem('moneymanager:open')
        const answer = await fetch('/api/v1/me/preferences', { headers: { 'X-Account': who } })
        return (await answer.json()).data.counted === true
      })
      // It is not asked again.
      await p.reload()
      await p.locator('.page-home').waitFor()
      assert.equal(await p.getByText('May we count what you use?').count(), 0)
      assert.equal((await mine()).prefs.counted, true)
    },
  },

  controls: {
    as: boss,
    hash: '#Controls',
    people: [mira],
    async run({ p, see, click, tap, sheet, closed, ask, go }) {
      await see('Everything is on')
      await see('Everybody has the same.')
      // Off at once, with an end to choose, and one tap back.
      await switchOf(p, 'AI for everyone').click()
      await see('AI is off for everyone')
      await see('Off until you switch it on')
      await click('For a week')
      await see('Off until Sunday 3 January')
      assert.deepEqual((await ask('/admin/rules')).off, { ai: { until: '2027-01-03' } })
      await see('AI is off for everyone until 3 January.')
      await click('Undo')
      await see('Off until you switch it on')
      await switchOf(p, 'AI for everyone').click()
      await see('Everything is on')

      // Many quick taps end at the right number, whatever arrives in between.
      const more = p.getByRole('button', { name: 'Each account: more' }).first()
      for (let i = 0; i < 6; i++) await more.click()
      await see('12 a day')
      await p.waitForFunction(async () => {
        const who = sessionStorage.getItem('moneymanager:open')
        const answer = await fetch('/api/v1/admin/rules', { headers: { 'X-Account': who } })
        return (await answer.json()).data.most.answers === 12
      })
      await see('12 a day')
      await p.reload()
      await see('12 a day')

      // One person has something else.
      await go('People')
      await click(/^Mira Nair/)
      await tap(/^Limits and switches/)
      await sheet().getByText('Only for Mira.').waitFor()
      assert.equal(await sheet().getByRole('button', { name: 'Same as everyone' }).count(), 0)
      await sheet().getByText('0 of 12 used today').waitFor()
      await sheet().getByRole('button', { name: 'AI answers: less' }).click()
      await sheet().getByText('0 of 10 used today').waitFor()
      await switchOf(sheet(), 'Reports as files for Mira').click()
      await sheet().getByText('Off until you switch it on').waitFor()
      await p.keyboard.press('Escape')
      await sheet()
        .getByText(/Reports as files off, 10 AI answers a day/)
        .waitFor()
      await p.keyboard.press('Escape')
      await closed()
      await go('Controls')
      await click(/^Mira Nair/)
      await tap('Same as everyone')
      await sheet().getByRole('button', { name: 'Same as everyone' }).waitFor({ state: 'detached' })
      for (let i = 0; i < 40 && (await ask('/admin/rules')).people.length; i++) await p.waitForTimeout(50)
      assert.deepEqual((await ask('/admin/rules')).people, [])
      await p.keyboard.press('Escape')
      await closed()
      await see('Everybody has the same.')

      await click('Changes')
      await sheet().getByText('AI answers: 12 a day, before 10').waitFor()
      await sheet().getByText('Everyone', { exact: false }).first().waitFor()
      await p.keyboard.press('Escape')
      await closed()
      // Nothing is cut off on the smallest phone.
      for (const width of [320, 390, 820, 1024, 1440]) {
        await p.setViewportSize({ width, height: 844 })
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        assert.ok(wide <= 0, `${width}: ${wide} too wide`)
      }
    },
  },

  // The person is told why, and never that something is broken.
  'switched-off': {
    hash: '#Profile',
    async run({ p, click, tap, sheet, server, closed }) {
      const most = {}
      await server.store.rules.create({
        _id: 'all',
        revision: 1,
        off: { ai: {}, reports: { until: '2027-01-03' } },
        most,
      })
      await p.reload()
      await click(/^Export/)
      await sheet().getByText('Reports as files are switched off until Sunday 3 January.').waitFor()
      assert.equal(await sheet().getByRole('button', { name: 'Make the file' }).count(), 0)
      await p.keyboard.press('Escape')
      await closed()
      await click(/^Assistant/)
      await sheet().getByText('AI is switched off for now.').waitFor()
      assert.equal(await sheet().getByText('not set up').count(), 0)
      await p.keyboard.press('Escape')
      await closed()
      await click(/^Backup/)
      const [file] = await Promise.all([p.waitForEvent('download'), tap(/^Save a file/)])
      assert.match(file.suggestedFilename(), /^moneymanager-/)
    },
  },

  suspend: {
    size: desktop,
    as: boss,
    hash: '#People',
    async run(page) {
      const { p, click, tap, fill, sheet, see, closed, ask } = page
      const asha = async () => (await ask('/admin/people')).people.find(({ email }) => email === owner.email)
      const other = await elsewhere(page)
      await other.signIn(owner)
      await other.p.locator('.app').waitFor()

      await click(/^Asha Rao/)
      await tap(/^Suspend or lock/)
      await tap('30 days')
      await tap('7 days')
      await fill('What they read', 'Too many reports in one week.')
      await tap('Suspend Asha')
      await sheet().getByText('Suspended until 3 January').first().waitFor()
      await sheet().getByText('Too many reports in one week.').waitFor()
      await p.keyboard.press('Escape')
      await closed()
      await see('0 can sign in, 1 suspended')

      // The other browser notices with its next request, and signing in says why.
      await other.p.reload()
      await other.p.waitForURL('**/account/login')
      assert.equal(await other.p.getByLabel('Email').inputValue(), owner.email)
      await other.signIn(owner)
      await other.see('Your account is suspended')
      await other.see('Until Sunday 3 January. On that day you can sign in again.')
      await other.see('Too many reports in one week.')
      await other.see('Everything you saved is still here')
      const [file] = await Promise.all([other.p.waitForEvent('download'), other.press('Save my records')])
      assert.equal(file.suggestedFilename(), 'moneymanager-2026-12-27.json')
      const saved = JSON.parse(await readFile(await file.path(), 'utf8'))
      assert.ok(saved.ledger.rows.length > 5)
      await other.see('The file is in your downloads.')

      await other.press('Ask for a review')
      await other.press('Send')
      await other.see('Enter your message.')
      await other.p.getByLabel('Message').fill('It was for <b>my</b> tax & loan. Sorry!')
      await other.press('Send')
      await other.see('Your message is sent.')
      await other.see('You wrote: “It was for <b>my</b> tax & loan. Sorry!”')
      assert.equal(await other.p.getByRole('button', { name: 'Ask for a review' }).filter({ visible: true }).count(), 0)
      // Leaving asks for the password, and can be left alone.
      await other.press('Delete my account')
      await other.p.getByLabel('Password for this account').fill('not this one')
      await other.press('Delete my account')
      await other.see('Check your current password.')
      await other.press('Back')
      await other.see('Until Sunday 3 January.')
      for (const width of [320, 390, 1440]) {
        await other.p.setViewportSize({ width, height: 760 })
        const wide = await other.p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        assert.ok(wide <= 0, `${width}: ${wide} too wide`)
      }

      // The super admin reads it, and lifts it.
      await p.reload()
      await see('Asks for a review')
      await click(/^Asha Rao/)
      await sheet().getByText('It was for <b>my</b> tax & loan. Sorry!').waitFor()
      await tap('Change')
      assert.equal(await sheet().getByLabel('What they read').inputValue(), 'Too many reports in one week.')
      await tap('Until I lift it')
      await tap('Save')
      await sheet().getByText('Suspended', { exact: true }).first().waitFor()
      await tap('Lift it')
      await sheet()
        .getByText(/^Suspend or lock/)
        .waitFor()
      assert.equal((await asha()).stopped, undefined)
      await other.p.goto(page.origin + '/account/login')
      await other.signIn(owner)
      await other.p.locator('.app').waitFor()
      await other.close()
    },
  },

  lock: {
    as: boss,
    hash: '#People',
    async run(page) {
      const { click, tap, sheet, closed, p, see, signedInLongAgo } = page
      await signedInLongAgo()
      await click(/^Asha Rao/)
      await tap(/^Suspend or lock/)
      await tap('Lock')
      await sheet().getByText('gets back in with a code by email').waitFor()
      await sheet().getByText('asha@example.test is not confirmed yet').waitFor()
      await tap('Lock the account of Asha')
      // The password was typed too long ago.
      await sheet().getByText('Confirm it’s you').waitFor()
      await sheet().getByLabel('Password').first().fill(boss.password)
      await tap('Continue')
      await sheet().getByText('Locked', { exact: true }).first().waitFor()
      const other = await elsewhere(page)
      await other.signIn(owner)
      await other.see('This account is locked')
      assert.equal(await other.p.getByText('Save my records').filter({ visible: true }).count(), 0)
      await tap('Unlock')
      await sheet()
        .getByText(/^Suspend or lock/)
        .waitFor()
      await p.keyboard.press('Escape')
      await closed()
      await see('1 can sign in')
      await other.close()
    },
  },
})

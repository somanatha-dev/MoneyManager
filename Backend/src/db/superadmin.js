// Makes the super admin, or gives them a new password when they are locked out. It asks for the password, so that it is
// never part of a command, a file or a log.
const path = require('node:path')
const { isSuper, mobile, showMobile, validEmail } = require('../../../Frontend/src/domain/people.js')
const { connect } = require('./index')
const { address: database, isLocal } = require('./address')
const { problem } = require('./problem')
const { asking } = require('./asking')
const { hasMoney, makeSuperAdmin, withMoney } = require('../services/identity')
const { makeRecoveryCodes } = require('../services/signin')

const usage = 'npm.cmd run superadmin name@example.com 9876543210 "Your name"'
const stop = (message) => {
  throw problem(message)
}
async function askPassword(ask) {
  for (;;) {
    const password = await ask('Password, at least 8 characters (it does not show): ', true)
    if (password.length < 8) console.log('That is too short.')
    else if (password !== (await ask('The same again: ', true))) console.log('Those were not the same.')
    else return password
  }
}

/** Says what happens to the accounts that are there, and asks before one of them changes. */
async function explain(s, email, ask) {
  const same = await s.users.findOne({ email }).lean()
  const now = await s.users.findOne({ role: 'Super admin' }).lean()
  const sameHasMoney = !!same && !!(await hasMoney(s, same._id))
  if (same && isSuper(same)) {
    console.log('\nThis account is the super admin already. It gets the password you choose now.')
    if (sameHasMoney)
      console.log(
        'There is money in it too. To keep the two apart, run this again with another email address of yours.'
      )
    return
  }
  if (sameHasMoney) stop(withMoney)
  if (same) console.log(`\n${email} has an account already, with nothing in it. It becomes the super admin.`)
  if (!now) return
  console.log(`\n${now.name} (${now.email}) is the super admin now, and gets an ordinary account:`)
  console.log('  - Its entries, its email and its password stay, and it stays signed in.')
  console.log('  - It no longer sees other people or error reports. Only the new account does.')
  if (!/^y(es)?$/i.test((await ask('Continue? Type yes or no: ')).trim())) stop('Nothing was changed.')
}

async function main([address = '', number = '', ...rest]) {
  require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true })
  const email = address.trim().toLowerCase()
  const phone = mobile(number)
  const name = rest.join(' ').trim()
  if (!validEmail(email) || !phone || !name) stop('Say who it is, like this:\n  ' + usage)
  const uri = database()
  const s = await connect(uri, { pool: 2 })
  const { ask, close } = asking()
  try {
    console.log(`Super admin: ${name}, ${email}, ${showMobile(phone)}`)
    console.log(isLocal(uri) ? 'On this computer, for trying things out.' : 'IN THE REAL DATABASE.')
    await explain(s, email, ask)
    const password = await askPassword(ask)
    const { id, isNew } = await makeSuperAdmin(s, { email, phone, name, password })
    console.log(isNew ? '\nThe super admin account is ready.' : '\nThis account is the super admin now.')
    console.log(`Sign in with ${email} and the password you just chose.`)
    if (!(await hasMoney(s, id)))
      console.log(
        'It opens the super admin page. There, confirm the address under You, or no notice about errors can reach you.'
      )
    // This command is for the day when nothing else works, so it must not end at a code that nobody can send.
    const codes = await makeRecoveryCodes(s, id)
    console.log(
      '\nIf it asks for a code and no email comes, use one of these. Each works once. Write them down now:\n'
    )
    for (const code of codes) console.log('  ' + code)
  } finally {
    close()
    await s.db.close()
  }
}
main(process.argv.slice(2)).catch((error) => {
  // Anything else could hold the address of the database.
  console.error(
    error.public ? error.message : `That did not work (${error.name}). Check MONGODB_URI in Backend/.env.`
  )
  process.exitCode = 1
})

// Makes the super admin, or gives them a new password when they are locked out. It asks for the password, so that it is
// never part of a command, a file or a log.
const path = require('node:path')
const { mobile, showMobile, validEmail } = require('../../../Frontend/src/domain/people.js')
const { connect } = require('./index')
const { address: database, isLocal } = require('./address')
const { problem } = require('./problem')
const { asking } = require('./asking')
const { makeSuperAdmin } = require('../services/identity')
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

/** Which account to use. Someone who used the app before does not have to leave their entries behind. */
async function choose(s, email, ask) {
  const people = await s.users.find({ removed: { $exists: false } }).lean()
  const now = people.find((u) => u.role === 'Super admin')
  const same = people.find((u) => u.email === email)
  if (now && now.email !== email) {
    console.log(`\n${now.name} (${now.email}) is the super admin now, and would become an admin.`)
    if (!/^y(es)?$/i.test((await ask('Continue? Type yes or no: ')).trim())) stop('Nothing was changed.')
  }
  if (same) {
    console.log(
      `\n${email} has an account already. It keeps its entries and gets the password you choose now.`
    )
    return
  }
  const others = people.filter((u) => u.role === 'Admin' && !u.invited)
  if (!others.length) return
  console.log('\nThere are admin accounts already:')
  others.forEach((u, i) => console.log(`  ${i + 1}  ${u.name}, ${u.email}`))
  console.log(
    'Is one of them yours? It can become the super admin, with the new email, and keep all its entries.'
  )
  const answer = (await ask('Type its number, or press Enter for a new, empty account: ')).trim()
  if (!answer) return
  return others[Number(answer) - 1]?._id ?? stop('There is no such number. Nothing was changed.')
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
    const keep = await choose(s, email, ask)
    const password = await askPassword(ask)
    const { id, isNew } = await makeSuperAdmin(s, { email, phone, name, password, keep })
    console.log(isNew ? '\nThe super admin account is ready.' : '\nThis account is the super admin now.')
    console.log(`Sign in with ${email} and the password you just chose.`)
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

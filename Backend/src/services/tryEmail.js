// Sends one real email through Brevo from this computer, and shows what Brevo says. It is for setting things up: the
// server itself never does this here. The key is typed in, so that it is never part of a command, a file or a log.
//
//   npm.cmd run email you@example.com no-reply@mail.example.com
const { validEmail } = require('../../../Frontend/src/domain/people.js')
const { asking } = require('../db/asking')
const { problem } = require('../db/problem')
const { createMailer } = require('./email')

/** What usually helps, by a word in the answer. */
const help = [
  [/IP address/i, 'In Brevo, open Security, Authorized IPs, and deactivate the blocking for API keys.'],
  [
    /key not found|unauthorized/i,
    'The key is wrong or was deleted. It begins with xkeysib-, not with xsmtpsib-.',
  ],
  [/permission|forbidden/i, 'The key may not send. Make a new one with "Transactional email" on "All".'],
  [
    /validation|activat|suspend/i,
    'Brevo has not let this account send yet. Write to its support and ask for it.',
  ],
  [/sender/i, 'Brevo does not know this sender. Look at Senders, domains, IPs.'],
]

async function main([to = '', from = '']) {
  if (!validEmail(to) || !validEmail(from))
    throw problem('Say to whom and from whom:\n  npm.cmd run email you@example.com no-reply@mail.example.com')
  const { ask, close } = asking()
  const key = await ask('The API key of Brevo (it does not show): ', true).finally(close)
  const { send, warning } = createMailer({
    NODE_ENV: 'production',
    EMAIL_PROVIDER: 'brevo',
    EMAIL_API_KEY: key,
    MAIL_FROM: from,
  })
  if (warning) throw problem(warning)
  try {
    await send({
      kind: 'code',
      to,
      subject: 'MoneyManager can send emails',
      text: 'It works. This was only a test.\n',
    })
    console.log(`Brevo took it. Look into the inbox of ${to}, and into the spam folder too.`)
  } catch ({ message }) {
    console.log(message)
    const [, tip] = help.find(([word]) => word.test(message)) || []
    if (tip) console.log(tip)
    process.exitCode = 1
  }
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.public ? error.message : `That did not work (${error.name}).`)
  process.exitCode = 1
})

// Sends emails. On a host they go to Brevo over https, because free hosts block the ports that email uses. On this
// computer they go to the pretend inbox in Docker. They are plain text on purpose: to anything prettier, Brevo adds a
// hidden picture that reports who has opened it, and it leads links through an address of its own.
const { randomUUID } = require('node:crypto')

const day = 86400000
/** Brevo sends 300 a day for free. The rest is left alone, because its day may begin at another time than ours. */
const limits = { perDay: 250, keptForCodes: 50 }

/** The two parts of `Name <address>`, or nothing if it is neither that nor an address. */
function sender(text = '') {
  const [, name, email] =
    /^\s*(?:"?([^"<>]*?)"?\s*<)?([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+?)>?\s*$/.exec(text) || []
  return email ? { name: name || 'MoneyManager', email } : null
}

/** Settings are pasted into a page of the host, and often a space or a new line comes with them. */
const tidied = (env) =>
  Object.fromEntries(
    ['EMAIL_PROVIDER', 'EMAIL_API_KEY', 'MAIL_FROM', 'SMTP_URL', 'NODE_ENV'].map((name) => [
      name,
      env[name]?.trim(),
    ])
  )

/** Why no email can be sent with these settings, or nothing. */
function problemWith({ EMAIL_PROVIDER: provider, EMAIL_API_KEY: key, SMTP_URL, MAIL_FROM, NODE_ENV }) {
  if (!provider && !SMTP_URL) return key ? 'EMAIL_API_KEY is set, but EMAIL_PROVIDER is empty.' : ''
  if (provider && !['brevo', 'smtp'].includes(provider))
    return 'EMAIL_PROVIDER can only be "brevo" or "smtp".'
  if (provider === 'brevo' && NODE_ENV !== 'production')
    return 'EMAIL_PROVIDER "brevo" writes to real people, so only a server on a host may use it.'
  if (provider === 'brevo' && !key) return 'EMAIL_PROVIDER is "brevo", but EMAIL_API_KEY is empty.'
  if (provider === 'smtp' && !SMTP_URL) return 'EMAIL_PROVIDER is "smtp", but SMTP_URL is empty.'
  if (!sender(MAIL_FROM)) return 'MAIL_FROM has to look like "MoneyManager <no-reply@example.com>".'
  return ''
}

/**
 * Takes room for one email, before it is sent. A part of every day is kept for codes, because without one somebody
 * cannot get in, and nothing else may use that up.
 */
function createBudget(store, now) {
  const { collection } = store.emailbudget
  return async function take(kind) {
    const id = randomUUID()
    const time = now()
    const most = kind === 'code' ? limits.perDay : limits.perDay - limits.keptForCodes
    const recent = {
      $filter: { input: { $ifNull: ['$sent', []] }, cond: { $gt: ['$$this.at', new Date(time - day)] } },
    }
    const next = {
      $let: {
        vars: { recent },
        in: {
          $cond: [
            { $lt: [{ $size: '$$recent' }, most] },
            { $concatArrays: ['$$recent', [{ id, at: new Date(time) }]] },
            '$$recent',
          ],
        },
      },
    }
    const change = () =>
      collection.findOneAndUpdate({ _id: 'all' }, [{ $set: { sent: next } }], {
        upsert: true,
        returnDocument: 'after',
      })
    // Two emails at once may both be the first one ever. The second try finds what the other one made.
    const { sent } = await change().catch((error) => {
      if (error.code !== 11000) throw error
      return change()
    })
    return sent.some((email) => email.id === id)
  }
}

/** What Brevo says went wrong, without the key or anybody's address. It ends up in the log of the host. */
const cleaned = (text, key) =>
  String(text ?? '')
    .replaceAll(key, '(key)')
    .replace(/[^\s<>@"']+@[^\s<>@"']+/g, '(address)')
    .slice(0, 300)

/** https://developers.brevo.com/reference/sendtransacemail */
function brevo({ EMAIL_API_KEY: key, MAIL_FROM }, transport) {
  const from = sender(MAIL_FROM)
  return async ({ to, subject, text }) => {
    // The same for both attempts. So if only the answer got lost, nobody gets the email twice.
    const headers = { idempotencyKey: randomUUID() }
    const body = JSON.stringify({ sender: from, to: [{ email: to }], subject, textContent: text, headers })
    for (let attempt = 1; ; attempt++) {
      const response = await transport('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body,
        signal: AbortSignal.timeout(10000),
      }).catch(({ name }) => ({ problem: name }))
      if (response.ok) return
      const answer = await response.json?.().catch(() => null)
      if (attempt === 2 && /^duplicate/.test(answer?.code)) return
      // Trying again helps after a bad moment, and never after a refusal.
      if (attempt === 1 && (response.problem || response.status >= 500)) continue
      const reason =
        response.problem || [response.status, answer?.code, answer?.message].filter(Boolean).join(' ')
      throw Error('Brevo: ' + cleaned(reason, key))
    }
  }
}

/**
 * What the settings allow. `send` is missing if there is no way to send emails, and `warning` says what is wrong with
 * settings that are not finished. They never keep the server from starting.
 */
function createMailer(settings, { transport = fetch, smtp, store, now = Date.now } = {}) {
  const env = tidied(settings)
  const warning = problemWith(env)
  if (warning || !(env.EMAIL_PROVIDER || env.SMTP_URL)) return { warning }
  const { MAIL_FROM: from, SMTP_URL } = env
  let post
  if (env.EMAIL_PROVIDER === 'brevo') post = brevo(env, transport)
  else {
    const server = smtp ?? require('nodemailer').createTransport(SMTP_URL)
    post = ({ to, subject, text }) => server.sendMail({ from, to, subject, text })
  }
  const take = store ? createBudget(store, now) : () => true
  return {
    warning: '',
    /** `kind` is "code" for what somebody needs to get in. */
    async send({ kind, ...email }) {
      if (!(await take(kind))) throw Error('The free emails of today are used up.')
      await post(email)
    },
  }
}
module.exports = { createMailer, limits }

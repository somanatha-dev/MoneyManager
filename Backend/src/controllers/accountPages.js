// Signing in, and everything around passwords. Signing in is the only way into the website, which opens after it.
const path = require('node:path')
const express = require('express')
const { glyphs } = require('../../../Frontend/src/components/glyphs.js')
const { addHelp, addText, addTitle } = require('../../../Frontend/src/domain/several.js')
const stopped = require('../../../Frontend/src/domain/stopped.js')

/** Each page has one form, or several that follow each other. `data-does` is what ../pages/account.js does with it. */
const pages = {
  login: [
    {
      does: 'login',
      title: 'Welcome back',
      text: 'Sign in to see where your money goes.',
      fields: ['email', 'password'],
      action: ['Sign in', 'Signing in'],
    },
    // Only on a device that has not proven itself yet, see ../services/signin.js.
    {
      does: 'enter',
      title: 'Enter the code',
      text: 'This browser is new here. A code by email shows that it is you.',
      fields: ['code', 'remember'],
      action: ['Continue', 'Checking'],
    },
    {
      does: 'spare',
      title: 'Use a recovery code',
      text: 'It is on the paper that you printed. Each one works once.',
      fields: ['spare', 'rememberToo'],
      action: ['Continue', 'Checking'],
    },
    // Only for a suspended account, see ../services/stopped.js. Until when and why are filled in there.
    {
      does: 'backup',
      title: stopped.pausedTitle,
      text: '',
      fields: ['why'],
      action: [stopped.backupName, 'Saving'],
    },
    {
      does: 'review',
      title: stopped.reviewName,
      text: stopped.reviewText + '.',
      fields: ['review'],
      action: ['Send', 'Sending'],
    },
    {
      does: 'leave',
      title: stopped.leaveName + '?',
      text: stopped.leaveText,
      fields: ['theirPassword'],
      action: [stopped.leaveName, 'Deleting'],
    },
  ],
  forgot: [
    {
      does: 'ask',
      title: 'Forgot your password?',
      text: 'We send a code to the email address in your account, if you have confirmed it.',
      fields: ['email'],
      action: ['Send code', 'Sending'],
    },
    {
      does: 'check',
      title: 'Enter the code',
      text: 'It has six digits and works for 10 minutes.',
      fields: ['code'],
      action: ['Continue', 'Checking'],
    },
    {
      does: 'reset',
      title: 'Choose a new password',
      text: 'You will be signed out everywhere else.',
      fields: ['newPassword'],
      action: ['Change password', 'Saving'],
    },
  ],
  choose: [
    {
      does: 'choose',
      title: 'Choose your own password',
      text: 'Somebody else chose the one you just used. Pick one that only you know.',
      fields: ['newPassword'],
      action: ['Save and open the app', 'Saving'],
    },
  ],
  verify: [
    {
      does: 'verify',
      title: 'Verify your email',
      text: 'One press and it is done.',
      fields: [],
      action: ['Confirm email', 'Confirming'],
    },
  ],
  email: [
    {
      does: 'email',
      title: 'Verify an email address',
      text: 'We send a private link to the address you enter.',
      fields: ['email', 'currentPassword'],
      action: ['Send verification link', 'Sending'],
    },
  ],
}
const secret = (label, autocomplete, more = '') => ({
  label,
  hidden: true,
  attributes: `type="password" autocomplete="${autocomplete}" minlength="8" maxlength="128" ${more}`,
})
const fields = {
  email: {
    label: 'Email',
    attributes: 'type="email" autocomplete="username" maxlength="120" placeholder="name@example.com"',
  },
  code: {
    label: 'Code',
    attributes:
      'class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" aria-describedby="sent"',
  },
  spare: {
    label: 'Recovery code',
    name: 'code',
    attributes:
      'autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="ABCD-EFGH-JKLM-NPQR"',
  },
  remember: { label: 'Remember this browser for 30 days', check: 'Not on a computer that others use too.' },
  password: secret('Password', 'current-password', 'placeholder="Your password"'),
  newPassword: { ...secret('Password', 'new-password', 'aria-describedby="rule"'), name: 'password' },
  currentPassword: secret('Current password', 'current-password'),
  review: {
    label: 'Message',
    tag: 'textarea',
    attributes: `rows="5" maxlength="${stopped.longestReview}" aria-describedby="review-hint"`,
    hint: stopped.reviewHint,
  },
}

const icon = (name, state) =>
  `<svg class="${state}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`
fields.theirPassword = { ...fields.password, label: 'Password for this account', name: 'password' }
fields.rememberToo = { ...fields.remember, name: 'remember' }
/** Why an account is suspended. The script puts the words in, and hides what does not fit. */
const whyHtml = `<p class="why"></p>
<p class="asked"></p>
<p class="calm">${stopped.pausedCalm}</p>`
const fieldHtml = (key) => {
  if (key === 'why') return whyHtml
  const { label, name = key, attributes, hidden, check, hint, tag = 'input' } = fields[key]
  if (check)
    return `<label class="tick"><input type="checkbox" name="${name}" checked aria-describedby="${key}-why"><span>${label}<small id="${key}-why">${check}</small></span></label>`
  return `<div class="field"><label for="${key}">${label}</label>
<${tag} id="${key}" name="${name}" ${attributes} required>${tag === 'input' ? '' : `</${tag}>`}
${hidden ? `<button type="button" class="show" aria-label="Show password" aria-pressed="false">${icon('eye', 'closed')}${icon('eyeOff', 'open')}</button>` : ''}</div>
${key === 'newPassword' ? '<p class="hint" id="rule">Use at least eight characters.</p>' : ''}
${hint ? `<p class="hint" id="${key}-hint">${hint}</p>` : ''}
${key === 'code' ? '<p class="hint" id="sent"></p>' : ''}`
}
const more = {
  login: `<a href="/account/forgot" data-for="login">Forgot your password?</a>
<p data-for="login" id="help">New here? Ask the person who runs MoneyManager for an account.</p>
<a href="/" id="others" data-for="login" hidden>Back to the accounts</a>
<button type="button" class="again" data-for="enter" hidden></button>
<button type="button" class="spare" data-for="enter" hidden>Use a recovery code</button>
<button type="button" data-for="backup" data-to="review" hidden>${stopped.reviewName}</button>
<button type="button" data-for="backup" data-to="leave" hidden>${stopped.leaveName}</button>
<button type="button" data-for="review leave" data-to="backup" hidden>Back</button>
<a href="/account/login" data-for="enter spare backup" hidden>Back to sign in</a>`,
  forgot: `<button type="button" class="again" data-for="check" hidden></button>
<a href="/account/login">Back to sign in</a>`,
  choose: '<a href="/account/login" id="others">Use another account</a>',
  verify: '<a href="/account/login">Back to sign in</a>',
  email: '<a href="/">Back to MoneyManager</a>',
}
const formHtml = ({ does, title, text, fields, action: [label, busy] }, i) =>
  `<form method="post" novalidate data-does="${does}" data-title="${title}" data-text="${text}"${i ? ' hidden' : ''}>
${fields.map(fieldHtml).join('\n')}
<p class="result" role="status"></p>
<button class="submit" data-busy="${busy}">${label}</button>
</form>`
/** What the script puts somewhere later. `{day}` is a day in words, and `{text}` is what somebody wrote. */
const words = Object.entries({
  ...{ title: addTitle, text: addText, help: addHelp },
  until: stopped.pausedUntilDay('{day}'),
  open: stopped.pausedUntilDay(),
  'no-reason': stopped.noReason,
  asked: stopped.reviewAsked('{text}'),
  sent: stopped.reviewSent,
})
  .map(([name, text]) => ` data-${name}="${text}"`)
  .join('')
const html = (key, forms) => `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>${forms[0].title} · MoneyManager</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/account/account.css">
<script src="/account/account.js"></script>
</head>
<body${key === 'login' ? words : ''}>
<header class="greeting">
<svg viewBox="0 0 34 25" fill="none" role="img" aria-label="MoneyManager"><path d="M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div aria-live="polite"><h1>${forms[0].title}</h1><p>${forms[0].text}</p></div>
</header>
<main class="paper">
${forms.map(formHtml).join('\n')}
<div class="more">${more[key]}</div>
</main>
</body>
</html>`

module.exports = function accountPages(app) {
  app.use('/account', express.static(path.join(__dirname, '../pages'), { index: false, redirect: false }))
  for (const [key, forms] of Object.entries(pages))
    app.get('/account/' + key, (req, res) => {
      // The script sends the form. A browser without it must not put a password anywhere else.
      const rules = res.get('Content-Security-Policy')
      res.set('Content-Security-Policy', rules.replace("form-action 'self'", "form-action 'none'"))
      res.send(html(key, forms))
    })
}

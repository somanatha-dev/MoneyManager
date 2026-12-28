// Sign-in and the pages behind private links. They work without the website, which only opens once signed in.
const path = require('node:path')
const express = require('express')
const { glyphs } = require('../../../Frontend/src/components/glyphs.js')

const pages = {
  login: {
    title: 'Welcome back',
    text: 'Sign in to see where your money goes.',
    endpoint: '/auth/sessions',
    fields: ['email', 'password'],
    action: ['Sign in', 'Signing in'],
  },
  setup: {
    title: 'Create your admin account',
    text: 'You will create the accounts of everyone else from Profile.',
    endpoint: '/auth/setup',
    fields: ['name', 'email', 'newPassword'],
    action: ['Create account', 'Creating'],
  },
  invite: {
    title: 'Choose a password',
    text: 'Your account is waiting for you.',
    endpoint: '/auth/invitations/accept',
    fields: ['newPassword'],
    action: ['Accept invitation', 'Saving'],
  },
  recover: {
    title: 'Set a new password',
    text: 'You will be signed out everywhere else.',
    endpoint: '/auth/recovery/complete',
    fields: ['newPassword'],
    action: ['Reset password', 'Saving'],
  },
  verify: {
    title: 'Verify your email',
    text: 'One press and it is done.',
    endpoint: '/auth/email/confirm',
    fields: [],
    action: ['Confirm email', 'Confirming'],
  },
  email: {
    title: 'Verify an email address',
    text: 'We send a private link to the address you enter.',
    endpoint: '/me/email-verifications',
    fields: ['email', 'currentPassword'],
    action: ['Send verification link', 'Sending'],
  },
}
const secret = (label, autocomplete, more = '') => ({
  label,
  hidden: true,
  attributes: `type="password" autocomplete="${autocomplete}" minlength="8" maxlength="128" ${more}`,
})
const fields = {
  name: { label: 'Your name', attributes: 'autocomplete="name" maxlength="60"' },
  email: {
    label: 'Email',
    attributes: 'type="email" autocomplete="username" maxlength="120" placeholder="name@example.com"',
  },
  password: secret('Password', 'current-password', 'placeholder="Your password"'),
  newPassword: { ...secret('Password', 'new-password', 'aria-describedby="rule"'), name: 'password' },
  currentPassword: secret('Current password', 'current-password'),
}

const icon = (name, state) =>
  `<svg class="${state}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`
const fieldHtml = (key) => {
  const { label, name = key, attributes, hidden } = fields[key]
  return `<div class="field"><label for="${key}">${label}</label>
<input id="${key}" name="${name}" ${attributes} required>
${hidden ? `<button type="button" class="show" aria-label="Show password" aria-pressed="false">${icon('eye', 'closed')}${icon('eyeOff', 'open')}</button>` : ''}</div>
${key === 'newPassword' ? '<p class="hint" id="rule">Use at least eight characters.</p>' : ''}`
}
const more = {
  login: `<details><summary>Forgot your password?</summary>
<p>Ask the person who created your account for a new sign-in link.</p></details>
<a href="/demo">Look around with sample data</a>`,
  email: '<a href="/">Back to MoneyManager</a>',
}
const html = (key, { title, text, endpoint, fields, action: [label, busy] }) => `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>${title} · MoneyManager</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/account/account.css">
<script src="/account/account.js"></script>
</head>
<body>
<header class="greeting">
<svg viewBox="0 0 34 25" fill="none" role="img" aria-label="MoneyManager"><path d="M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div><h1>${title}</h1><p>${text}</p></div>
</header>
<main class="paper">
<form method="post" novalidate data-page="${key}" data-endpoint="${endpoint}">
${fields.map(fieldHtml).join('\n')}
<p id="result" role="status"></p>
<button class="submit" data-busy="${busy}">${label}</button>
</form>
<div class="more">${more[key] || '<a href="/account/login">Back to sign in</a>'}</div>
</main>
</body>
</html>`

module.exports = function accountPages(app) {
  app.use('/account', express.static(path.join(__dirname, '../pages'), { index: false, redirect: false }))
  for (const [key, page] of Object.entries(pages))
    app.get('/account/' + key, (req, res) => {
      // The script sends the form. A browser without it must not put a password anywhere else.
      res.set('Content-Security-Policy', res.get('Content-Security-Policy') + "; form-action 'none'")
      res.send(html(key, page))
    })
}

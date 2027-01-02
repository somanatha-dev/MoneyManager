// Loaded before the page is drawn, so that it opens in the theme chosen on the website.
try {
  const { theme } = JSON.parse(localStorage.getItem('moneymanager:salary:1:preferences')) || {}
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {}

/** The accounts in this browser, and the one that this tab shows. The website keeps them, see Frontend/src/app/several.js. */
const several = {
  list() {
    try {
      const list = JSON.parse(localStorage.getItem('moneymanager:accounts'))
      return Array.isArray(list) ? list : []
    } catch {
      return []
    }
  },
  open: () => sessionStorage.getItem('moneymanager:open') || '',
  show: (id) =>
    id ? sessionStorage.setItem('moneymanager:open', id) : sessionStorage.removeItem('moneymanager:open'),
}

async function request(path, { headers, ...options } = {}) {
  const who = several.open()
  const named = { ...headers, ...(who ? { 'X-Account': who } : {}) }
  const response = await fetch('/api/v1' + path, { ...options, headers: named }).catch(() => null)
  const { data, error } = (await response?.json().catch(() => null)) || {}
  if (!response?.ok) {
    const { message = 'Could not connect. Please try again.', code, stopped } = error || {}
    throw Object.assign(Error(message), { code, stopped })
  }
  return data
}
async function send(method, path, body) {
  const { csrf } = await request('/auth/csrf')
  const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }
  return request(path, { method, headers, body: JSON.stringify(body) })
}
/** Other open tabs with the same account follow: `{ login: id }` or `{ logout: id }`. */
function tellTabs(news) {
  const channel = new BroadcastChannel('money-access')
  channel.postMessage(news)
  channel.close()
}
/** The address someone typed, so that they type it only once on their way through these pages. */
const typed = {
  name: 'moneymanager:email',
  get: () => sessionStorage.getItem(typed.name) || '',
  set: (email) => (email ? sessionStorage.setItem(typed.name, email) : sessionStorage.removeItem(typed.name)),
}

document.addEventListener('DOMContentLoaded', () => {
  const $ = (selector, root = document) => root.querySelector(selector)
  const forms = [...document.forms]
  const again = $('.again')
  const email = $('#email')
  let form = forms[0]
  /** What the server gave out for a right password that still needs a code. */
  let step = null
  /** The same for a suspended account: until when, why, and the ticket for what is still possible. */
  let paused = null
  // The private part of a link from an email, or what a right code gave. It never stays in the address bar.
  let token = location.hash.slice(1)
  if (token) history.replaceState(null, '', location.pathname)

  function say(message, good) {
    const result = $('.result', form)
    result.textContent = message
    result.toggleAttribute('data-good', !!good)
  }
  /** Goes on to another form of the same page. */
  function show(does) {
    form = forms.find((item) => item.dataset.does === does)
    for (const item of forms) item.hidden = item !== form
    for (const item of document.querySelectorAll('[data-for]'))
      item.hidden = !item.dataset.for.split(' ').includes(does) || (item.matches('.spare') && !step?.spare)
    $('h1').textContent = form.dataset.title
    $('.greeting p').textContent = form.dataset.text
    say('')
    $('input, textarea', form)?.focus()
  }

  /** A new code can be asked for once a minute. */
  let waiting
  function wait(seconds) {
    clearInterval(waiting)
    const until = Date.now() + seconds * 1000
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000)
      again.disabled = left > 0
      again.textContent = left > 0 ? `Send a new code in ${left} s` : 'Send a new code'
      if (left <= 0) clearInterval(waiting)
    }
    tick()
    waiting = setInterval(tick, 1000)
  }
  async function askForCode() {
    const { by, wait: seconds } = await send('POST', '/auth/recovery', { email: typed.get() })
    const [place, help] =
      by === 'mobile' ? ['mobile number', 'Ask'] : ['email address', 'Look into the spam folder too, or ask']
    $('#sent').textContent =
      `If ${typed.get()} has an account, the code is on its way to its ${place}. ` +
      `Nothing after a minute? ${help} the person who runs MoneyManager.`
    wait(seconds)
  }

  function open({ me }) {
    typed.set('')
    several.show(me.id)
    tellTabs({ login: me.id })
    location.replace(me.temporary ? '/account/choose' : '/')
  }
  const longDay = (day) =>
    new Date(day)
      .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
      .replace(',', '')
  /** The account is suspended. Instead of signing in, this says why and what is still possible. */
  function pause(news) {
    paused = news
    const { until, open, noReason, asked } = document.body.dataset
    const first = forms.find((item) => item.dataset.does === 'backup')
    first.dataset.text = paused.until ? until.replace('{day}', () => longDay(paused.until)) : open
    $('.why', first).textContent = paused.words || noReason
    $('.asked', first).textContent = paused.review ? asked.replace('{text}', () => paused.review) : ''
    $('.submit', first).hidden = !paused.entries
    show('backup')
    $('[data-to=review]').hidden = !!paused.review
  }
  /** Half an hour is over, or the account is open again. */
  const stillPaused = (path, body) =>
    send('POST', '/auth/stopped/' + path, { ticket: paused.ticket, ...body }).catch((error) => {
      if (error.code === 'TICKET') show('login')
      throw error
    })
  const problems = {
    mail: 'The email could not be sent just now. Try again in a few minutes.',
    limit:
      'There were too many codes today. Use the last one, or ask for a new password with “Forgot your password?”.',
  }
  /** Says where the code went, or why it did not. */
  function tellAbout({ to, wait: seconds, problem }) {
    $('#sent').textContent = problem
      ? ''
      : `It is on its way to ${to} and works for 10 minutes. Nothing after a minute? Look into the spam folder too. ` +
        'If that is not your address, ask the person who runs MoneyManager.'
    if (problem) say(problems[problem])
    wait(seconds)
  }
  async function finish({ code, remember }) {
    try {
      open(await send('POST', '/auth/sessions/code', { ticket: step.ticket, code, remember: !!remember }))
    } catch (error) {
      if (error.stopped) return pause(error.stopped)
      if (error.code !== 'TICKET') throw error
      // Ten minutes are over, or their access has changed.
      show('login')
      throw error
    }
  }
  const does = {
    async login(body) {
      let answer
      try {
        answer = await send('POST', '/auth/sessions', body)
      } catch (error) {
        if (!error.stopped) throw error
        return pause(error.stopped)
      }
      if (!answer.step) return open(answer)
      step = answer
      show('enter')
      tellAbout(answer)
    },
    enter: finish,
    spare: finish,
    /** All records as a file, as the page "Backup" of the website saves them. */
    async backup() {
      const file = await stillPaused('backup')
      const text = JSON.stringify(file, null, 2)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      link.download = `moneymanager-${file.saved}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      say('The file is in your downloads.', true)
    },
    async review({ review }) {
      const text = review.trim()
      await stillPaused('review', { text })
      pause({ ...paused, review: text })
      say(document.body.dataset.sent, true)
    },
    async leave({ password }) {
      await stillPaused('leave', { password })
      tellTabs({ logout: several.list().find((item) => item.email === typed.get().toLowerCase())?.id })
      location.replace('/account/login?closed')
    },
    async ask(body) {
      typed.set(body.email.trim())
      await askForCode()
      show('check')
    },
    async check({ code }) {
      const answer = await send('POST', '/auth/recovery/check', { email: typed.get(), code })
      token = answer.token
      show('reset')
    },
    async reset({ password }) {
      await send('POST', '/auth/recovery/complete', { token, password })
      tellTabs({ logout: several.list().find((item) => item.email === typed.get().toLowerCase())?.id })
      location.replace('/account/login?changed')
    },
    async choose(body) {
      try {
        await send('PUT', '/me/first-password', body)
      } catch (error) {
        if (error.code !== 'AUTH_REQUIRED') throw error
        return location.replace('/account/login')
      }
      tellTabs({ login: several.open() })
      location.replace('/')
    },
    async verify() {
      await send('POST', '/auth/email/confirm', { token })
      // A new address signs everybody out. The one that was there before does not.
      const me = await request('/auth/session').then(
        ({ me }) => me,
        () => null
      )
      if (me) tellTabs({ login: me.id })
      if (me) location.replace('/#Profile')
      else location.replace(several.list().length > 1 ? '/' : '/account/login?ready')
    },
    async email(body) {
      await send('POST', '/me/email-verifications', body)
      typed.set('')
      form.reset()
      say('Check your inbox to finish, and the spam folder too.', true)
    },
  }

  // One more account, beside those that are here already.
  const isMore = location.search === '?add' && several.list().length > 0
  const back = $('#others')
  if (isMore) {
    const { title, text, help } = document.body.dataset
    Object.assign(form.dataset, { title, text })
    $('h1').textContent = title
    $('.greeting p').textContent = text
    $('#help').textContent = help
    typed.set('')
    back.textContent = 'Back'
  }
  if (back && form.dataset.does === 'login') {
    back.hidden = !isMore && several.list().length < 2
    // Whoever does not sign in to this one wants the circles.
    back.onclick = () => isMore || several.show('')
  } else if (back) back.onclick = () => several.show('')
  if (location.search === '?changed') say('Your password is changed. Sign in with the new one.', true)
  if (location.search === '?closed')
    say('Your account is deleted. For 30 days the person who runs MoneyManager can bring it back.', true)
  if (location.search === '?ready') say('Your email is confirmed. Sign in to continue.', true)
  if (email) {
    email.value = typed.get()
    if (form.dataset.does !== 'email') email.addEventListener('change', () => typed.set(email.value.trim()))
  }
  if (again)
    again.onclick = async () => {
      again.disabled = true
      say('')
      const next = step
        ? send('POST', '/auth/sessions/code/again', { ticket: step.ticket }).then(tellAbout)
        : askForCode()
      await next.catch((error) => {
        if (error.code === 'TICKET') show('login')
        say(error.message)
        wait(0)
      })
      if (form.hidden || form.dataset.does === 'login') return
      $('#code').focus()
    }

  const spare = $('button.spare')
  if (spare) spare.onclick = () => show('spare')
  for (const button of document.querySelectorAll('[data-to]'))
    button.onclick = () => (button.dataset.to === 'backup' ? pause(paused) : show(button.dataset.to))

  for (const button of document.querySelectorAll('.show'))
    button.onclick = () => {
      const field = $('input', button.parentElement)
      const shown = field.type === 'password'
      field.type = shown ? 'text' : 'password'
      button.setAttribute('aria-pressed', shown)
      field.focus()
    }

  /** The first field that still needs something, and what to say about it. */
  function problem() {
    for (const field of form.querySelectorAll('input:not([type=checkbox]), textarea')) {
      const { valueMissing, typeMismatch, patternMismatch, tooShort } = field.validity
      const name = field.labels[0].textContent.toLowerCase()
      if (valueMissing) return [field, field.name === 'code' ? 'Enter the code.' : 'Enter your ' + name + '.']
      if (typeMismatch) return [field, 'Enter your full email address.']
      if (patternMismatch) return [field, 'The code has six digits.']
      if (tooShort && field.id === 'newPassword') return [field, 'Use at least eight characters.']
    }
  }
  async function submit(event) {
    event.preventDefault()
    const button = $('.submit', form)
    if (button.disabled) return
    const [field, text] = problem() || []
    if (field) {
      field.setAttribute('aria-invalid', true)
      field.focus()
      return say(text)
    }
    const label = button.textContent
    button.disabled = true
    button.textContent = button.dataset.busy
    say('')
    try {
      await does[form.dataset.does](Object.fromEntries(new FormData(form)))
    } catch (error) {
      say(error.message)
      if (error.code === 'CODE') $('input[name=code]', form).select()
    } finally {
      button.disabled = false
      button.textContent = label
    }
  }
  for (const item of forms) {
    item.onsubmit = submit
    item.oninput = ({ target }) => {
      target.removeAttribute('aria-invalid')
      say('')
      if (target.id !== 'code') return
      target.value = target.value.replace(/\D/g, '')
      // The last digit is as good as pressing the button, unless there is something to tick below it.
      if (target.value.length === 6 && !$('[type=checkbox]', form)) form.requestSubmit()
    }
  }
})

// Loaded before the page is drawn, so that it opens in the theme chosen on the website.
try {
  const { theme } = JSON.parse(localStorage.getItem('moneymanager:salary:1:preferences')) || {}
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {}

async function request(path, options) {
  const response = await fetch('/api/v1' + path, options).catch(() => null)
  const { data, error } = (await response?.json().catch(() => null)) || {}
  if (!response?.ok) {
    const { message = 'Could not connect. Please try again.', code } = error || {}
    throw Object.assign(Error(message), { code })
  }
  return data
}
async function send(method, path, body) {
  const { csrf } = await request('/auth/csrf')
  const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }
  return request(path, { method, headers, body: JSON.stringify(body) })
}
/** Other open tabs follow. */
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
    again.hidden = does !== 'check'
    $('h1').textContent = form.dataset.title
    $('.greeting p').textContent = form.dataset.text
    say('')
    $('input', form).focus()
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
      `Nothing after a minute? ${help} your admin for a new password.`
    wait(seconds)
  }

  const does = {
    async login(body) {
      const { me } = await send('POST', '/auth/sessions', body)
      typed.set('')
      tellTabs('login')
      location.replace(me.temporary ? '/account/choose' : '/')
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
      tellTabs('logout')
      location.replace('/account/login?changed')
    },
    async choose(body) {
      try {
        await send('PUT', '/me/first-password', body)
      } catch (error) {
        if (error.code !== 'AUTH_REQUIRED') throw error
        return location.replace('/account/login')
      }
      tellTabs('login')
      location.replace('/')
    },
    async verify() {
      await send('POST', '/auth/email/confirm', { token })
      // A new address signs everybody out. The one that was there before does not.
      const isIn = await request('/auth/session').then(
        () => true,
        () => false
      )
      tellTabs(isIn ? 'login' : 'logout')
      location.replace(isIn ? '/#Profile' : '/account/login?ready')
    },
    async email(body) {
      await send('POST', '/me/email-verifications', body)
      typed.set('')
      form.reset()
      say('Check your inbox to finish, and the spam folder too.', true)
    },
  }

  if (location.search === '?changed') say('Your password is changed. Sign in with the new one.', true)
  if (location.search === '?ready') say('Your email is confirmed. Sign in to continue.', true)
  if (email) {
    email.value = typed.get()
    if (form.dataset.does !== 'email') email.addEventListener('change', () => typed.set(email.value.trim()))
  }
  if (again)
    again.onclick = async () => {
      again.disabled = true
      say('')
      await askForCode().catch((error) => {
        say(error.message)
        wait(0)
      })
      $('#code').focus()
    }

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
    for (const field of form.querySelectorAll('input')) {
      const { valueMissing, typeMismatch, patternMismatch, tooShort } = field.validity
      const name = field.labels[0].textContent.toLowerCase()
      if (valueMissing) return [field, field.id === 'code' ? 'Enter the code.' : 'Enter your ' + name + '.']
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
      if (error.code === 'CODE') $('#code').select()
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
      // The last digit is as good as pressing the button.
      if (target.value.length === 6) form.requestSubmit()
    }
  }
})

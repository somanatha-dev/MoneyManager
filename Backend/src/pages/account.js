// Loaded before the page is drawn, so that it opens in the theme chosen on the website.
try {
  const { theme } = JSON.parse(localStorage.getItem('moneymanager:salary:1:preferences')) || {}
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {}

async function request(path, options) {
  const response = await fetch('/api/v1' + path, options).catch(() => null)
  const { data, error } = (await response?.json().catch(() => null)) || {}
  if (!response?.ok) throw Error(error?.message || 'Could not connect. Please try again.')
  return data
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('form')
  const result = document.querySelector('#result')
  const submit = form.querySelector('.submit')
  const { endpoint, page } = form.dataset
  // The private part of an invitation or recovery link. It never stays in the address bar.
  const token = location.hash.slice(1)
  if (token) history.replaceState(null, '', location.pathname)

  function say(message, good) {
    result.textContent = message
    result.toggleAttribute('data-good', !!good)
  }
  if (location.search === '?ready') say('Your account is ready. Sign in to continue.', true)

  for (const button of form.querySelectorAll('.show'))
    button.onclick = () => {
      const field = button.parentElement.querySelector('input')
      const shown = field.type === 'password'
      field.type = shown ? 'text' : 'password'
      button.setAttribute('aria-pressed', shown)
      field.focus()
    }

  /** The first field that still needs something, and what to say about it. */
  function problem() {
    for (const field of form.querySelectorAll('input')) {
      const { valueMissing, typeMismatch, tooShort } = field.validity
      const name = field.labels[0].textContent.toLowerCase()
      if (valueMissing) return [field, 'Enter your ' + name.replace(/^your /, '') + '.']
      if (typeMismatch) return [field, 'Enter your full email address.']
      if (tooShort && page !== 'login') return [field, 'Use at least eight characters.']
    }
  }
  form.oninput = ({ target }) => {
    target.removeAttribute('aria-invalid')
    say('')
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (submit.disabled) return
    const [field, text] = problem() || []
    if (field) {
      field.setAttribute('aria-invalid', true)
      field.focus()
      return say(text)
    }
    const label = submit.textContent
    submit.disabled = true
    submit.textContent = submit.dataset.busy
    say('')
    try {
      const { csrf } = await request('/auth/csrf')
      const body = Object.fromEntries(new FormData(form))
      if (!['login', 'email'].includes(page)) body.token = token
      await request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(body),
      })
      if (page === 'email') {
        form.reset()
        return say('Check your inbox to finish.', true)
      }
      // Other open tabs follow.
      const channel = new BroadcastChannel('money-access')
      channel.postMessage(page === 'login' ? 'login' : 'logout')
      channel.close()
      location.replace(page === 'login' ? '/' : '/account/login?ready')
    } catch (error) {
      say(error.message)
    } finally {
      submit.disabled = false
      submit.textContent = label
    }
  }
})

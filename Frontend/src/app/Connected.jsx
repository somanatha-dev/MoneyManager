import axios from 'axios'
import { useEffect, useState } from 'react'
import { Ledger } from './Ledger.jsx'
import { clock } from '../domain/model.js'

function connect(signal, channel) {
  const http = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 15000, signal })
  let csrf
  let owner
  let pending
  let saving = false
  let leaving = false
  const login = () => {
    if (leaving) return
    leaving = true
    document.getElementById('root').hidden = true
    location.replace('/account/login')
  }
  http.interceptors.request.use((config) => {
    if (owner) config.headers['X-Account'] = owner
    if (csrf && config.method !== 'get') config.headers['X-CSRF-Token'] = csrf
    return config
  })
  http.interceptors.response.use(
    (response) => response.data,
    (error) => {
      const status = error.response?.status
      const failure = error.response?.data?.error
      if (status === 401 && !signal.aborted) login()
      const message = failure?.message || 'Could not connect. Your draft is still here. Please retry.'
      return Promise.reject(Object.assign(new Error(message), { status, code: failure?.code }))
    }
  )
  async function initialize() {
    const [initial, guard] = await Promise.all([http.get('/bootstrap'), http.get('/auth/csrf')])
    const { me, ledger, preferences } = initial.data
    owner = me.id
    csrf = guard.data.csrf
    const people = me.role === 'Admin' ? (await http.get('/admin/people')).data.people : []
    const offset = Date.parse(initial.meta.asOf) - Date.parse(clock())
    return {
      http,
      me,
      people,
      preferences,
      offset,
      signOut,
      mutate,
      refresh,
      db: ledger,
      meta: initial.meta,
    }
  }
  async function signOut() {
    await http.delete('/auth/session')
    channel.postMessage('logout')
    login()
  }
  /** What changed since a mark, from any device. Usually nothing, and then the answer is empty. */
  async function refresh(mark) {
    if (saving || !mark) return
    const news = await http.get('/ledger/changes', { params: { since: mark } })
    return saving ? undefined : news
  }
  async function mutate(command, revision) {
    if (saving || signal.aborted) return
    saving = true
    try {
      const [url, data, method = 'post'] = command
      // A new record is named again on every press of Save. A retry sends the first name.
      const signature = JSON.stringify([url, method, { ...data, id: undefined }, revision])
      if (pending && pending.signature !== signature) {
        throw new Error('A previous save is unconfirmed. Retry the original save or reload to check its result.')
      }
      pending ||= { key: crypto.randomUUID(), signature, data }
      const sent = pending.data
      const headers = { 'If-Match': '"' + revision + '"', 'Idempotency-Key': pending.key }
      let result
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          result = await http.request({ url, method, data: sent, headers })
          break
        } catch (error) {
          if (error.status && error.status < 500) {
            pending = null
            if (error.code === 'CSRF') csrf = (await http.get('/auth/csrf')).data.csrf
            throw error
          }
          if (signal.aborted || attempt) throw error
        }
      }
      pending = null
      return result
    } finally {
      saving = false
    }
  }
  return initialize()
}

export default function Connected() {
  const [remote, setRemote] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const channel = new BroadcastChannel('money-access')
    channel.onmessage = ({ data }) => {
      document.getElementById('root').hidden = true
      location.replace(data === 'login' ? '/' : '/account/login')
    }
    function revisit(event) {
      if (event.persisted) location.reload()
    }
    window.addEventListener('pageshow', revisit)
    connect(controller.signal, channel)
      .then((value) => {
        if (!controller.signal.aborted) setRemote(value)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => {
      channel.close()
      controller.abort()
      window.removeEventListener('pageshow', revisit)
    }
  }, [])
  if (error)
    return (
      <main role="alert">
        {error}{' '}
        <button className="btn" onClick={() => location.reload()}>
          Retry
        </button>
      </main>
    )
  return remote ? <Ledger remote={remote} /> : null
}

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { follow } from '../domain/sync.js'

const minute = 60000

export function useOnline(remote, setDb, setToast, setError, busy) {
  const [me, setMe] = useState(remote?.me)
  const [people, setPeople] = useState(remote?.people)
  const [started, setStarted] = useState(!!remote?.db)
  /** The ledger exactly as the server last sent it, and the mark to catch up from. */
  const held = useRef({ db: remote?.db, revision: 0, ...remote?.meta })
  const inFlight = useRef(false)
  const http = remote?.http

  function warn(e) {
    setError(e.message)
    if (busy) setToast({ message: e.message })
    return false
  }
  function update(result) {
    const { revision, mark } = result.meta
    if (revision < held.current.revision) return
    held.current = { db: follow(held.current.db, result.data), revision, mark }
    setStarted(true)
    setDb(held.current.db)
    setToast(null)
    setError('')
  }
  const refresh = useEffectEvent(async () => {
    if (!remote || inFlight.current) return
    try {
      const result = await remote.refresh(held.current.mark)
      // Nothing moves under an open sheet. Asking still notices when access has ended.
      if (busy || !result || inFlight.current) return
      if (result.meta.revision > held.current.revision) update(result)
    } catch (e) {
      warn(e)
    }
  })
  useEffect(() => {
    if (!remote) return
    const check = () => {
      if (!document.hidden) refresh()
    }
    const interval = setInterval(check, 30000)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', check)
    }
  }, [remote])

  const catchUp = async () => update(await http.get('/ledger/changes', { params: { since: held.current.mark } }))
  /** A new entry does not depend on what another device just saved, so it goes after it by itself. */
  async function send(command) {
    try {
      return await remote.mutate(command, held.current.revision)
    } catch (e) {
      const [url, , method = 'post'] = command
      if (e.status !== 412 || url !== '/entries' || method !== 'post') throw e
      await catchUp()
      return remote.mutate(command, held.current.revision)
    }
  }
  async function save(command, message) {
    if (inFlight.current) return false
    inFlight.current = true
    try {
      if (!Array.isArray(command)) throw new Error('This operation needs a connected ledger.')
      const result = await send(command)
      if (!result) return false
      update(result)
      const op = result.meta.operation
      if (message)
        setToast({
          message,
          undo: op ? () => save(['/operations/' + op + '/undo', {}], 'Change undone.') : undefined,
        })
      return true
    } catch (e) {
      if (e.status === 412) {
        try {
          await catchUp()
        } catch (failure) {
          return warn(failure)
        }
      }
      return warn(e)
    } finally {
      inFlight.current = false
    }
  }

  const match = (version) => ({ headers: { 'If-Match': '"' + version + '"' } })
  async function manage(person, action, data = {}) {
    try {
      const method = ['role', 'access'].includes(action) ? 'put' : 'post'
      const result = await http[method]('/admin/people/' + person.id + '/' + action, data, match(person.revision))
      setPeople((all) => all.map((x) => (x.id === person.id ? result.data.person : x)))
      return result.data
    } catch (e) {
      if (e.status === 412) {
        try {
          setPeople((await http.get('/admin/people')).data.people)
        } catch (failure) {
          return warn(failure)
        }
      }
      return warn(e)
    }
  }
  const accounts = {
    me,
    people,
    manage,
    online: true,
    setSignedOut: () => remote.signOut().catch(warn),
    async invite(draft) {
      const { data } = await http.post('/admin/people', draft)
      setPeople((all) => [...all, data.person])
      return { ...data.person, link: data.link }
    },
    async edit({ name, phone, email }) {
      const result = await http.patch('/me', { name, phone }, match(me.revision))
      setMe(result.data)
      if (email.trim().toLowerCase() !== me.email) {
        location.assign('/account/email')
        return false
      }
      return true
    },
    async password(password, currentPassword) {
      await http.put('/me/password', { password, currentPassword })
      location.replace('/account/login')
      return true
    },
  }
  async function checkImport(ledger) {
    // A hosted database takes a while to write years of entries.
    const options = { ...match(held.current.revision), timeout: 5 * minute }
    const { data } = await http.post('/imports/validate', { ledger }, options)
    return data.importId
  }
  return {
    accounts,
    save,
    checkImport,
    started,
    async preferences(patch) {
      try {
        await http.patch('/me/preferences', patch)
        setError('')
        setToast(null)
        return true
      } catch (e) {
        return warn(e)
      }
    },
    download: () => http.get('/backups/export'),
  }
}

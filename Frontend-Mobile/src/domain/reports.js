// The error reports, as the super admin reads them in both apps. How one is made is in report.js.
import { label, shift, twelve } from './model.js'

const nothing = { list: null, space: null, server: null, problem: '' }

/** What was read last stays in memory, so the list is there at once the next time. `account` is from createAccount. */
export function createReports(account) {
  let state = nothing
  let reader = ''
  const listeners = new Set()
  function set(change) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  const me = () => account.get().me?.id ?? ''
  const put = (report) => set({ list: state.list?.map((item) => (item.id === report.id ? report : item)) ?? null })
  const change = async ({ id }, next) => {
    const { data } = await account.call('/admin/reports/' + id, { method: 'PATCH', body: { state: next } })
    put(data)
    return data
  }
  return {
    // Never what somebody else has read on this device.
    get: () => (reader === me() ? state : nothing),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async load() {
      const who = me()
      try {
        const [{ data }, server] = await Promise.all([
          account.call('/admin/reports'),
          // What it can do is an extra. The reports are there without it.
          account.call('/admin/server').then(
            (answer) => answer.data,
            () => null
          ),
        ])
        if (me() !== who) return
        reader = who
        set({ list: data.reports, space: data.space ?? null, server, problem: '' })
      } catch (error) {
        if (me() !== who) return
        if (reader !== who) state = nothing
        reader = who
        set({ problem: error.message })
      }
    },
    /** All of one report. It counts as seen from now on. */
    async read(report) {
      if (report.state === 'new') return change(report, 'seen')
      return (await account.call('/admin/reports/' + report.id)).data
    },
    solve: (report) => change(report, 'solved'),
    async remove({ id }) {
      await account.call('/admin/reports/' + id, { method: 'DELETE' }).catch((error) => {
        // It is gone already, because its time was up.
        if (error.status !== 404) throw error
      })
      set({ list: state.list?.filter((item) => item.id !== id) ?? null })
    },
  }
}

// ---- Words

const isTightFrom = 0.7
/** Then there is still time to do something, before nobody can save any more. */
export const isTight = ({ used, most }) => used / most >= isTightFrom
export function spaceText({ used, most }) {
  const megabytes = (bytes) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)
  return `${megabytes(used)} of ${megabytes(most)} MB used`
}

export const newReports = (list) => list?.filter(({ state }) => state === 'new').length ?? 0
export const reportWho = ({ who, source }) => who || (source === 'server' ? 'The server' : 'Someone')

const pages = { Ask: 'Assistant' }
const pageOf = ({ screen }) => {
  const [page] = screen.split(', ')
  return pages[page] ?? page
}
/** What happened, for somebody who does not read code. */
export function reportTitle(report) {
  if (report.source === 'server') return 'A request failed'
  const page = pageOf(report)
  if (report.kind === 'crash') return page ? page + ' page stopped' : 'The app stopped'
  return page ? 'Something failed on ' + page : 'Something failed'
}
const times = ({ count }) => (count === 1 ? 'once' : count === 2 ? 'twice' : count + '\u00a0times')
const versionOf = ({ app }) => app.replace(/ .*/, '')
const placeWords = ({ source, app }) =>
  source === 'phone' ? ('App ' + versionOf({ app })).trim() : source === 'website' ? 'Website' : 'Server'

/** "today, 9:14 pm" */
export function reportTime(at, today) {
  const [day, time] = at.split('T')
  const words = day === today ? 'today' : day === shift(today, -1) ? 'yesterday' : label(day)
  return words + ', ' + twelve(time)
}
/** One line under the name. */
export const reportLine = (report) =>
  [reportTitle(report), placeWords(report), ...(report.count > 1 ? [times(report)] : [])].join(' · ')

/** Everything that is known, as pairs of a name and a value. */
export function reportFacts(report, today) {
  const { source, screen, app, system, device, count, first, last, what } = report
  const [, sheet] = screen.split(', ')
  const where = source === 'server' ? screen : [pageOf(report), sheet && `“${sheet}” was open`].filter(Boolean).join(', ')
  return [
    ['Person', reportWho(report)],
    [count > 1 ? 'Last time' : 'When', reportTime(last, today)],
    count > 1 && ['First time', reportTime(first, today)],
    count > 1 && ['How often', count + ' times'],
    where && [source === 'server' ? 'Request' : 'Page', where],
    app && ['Version', app],
    device && [source === 'website' ? 'Browser' : 'Phone', device],
    system && ['System', system],
    ['Mistake', what],
  ].filter(Boolean)
}
/** For whoever repairs it. */
export const reportText = (report, today) =>
  [
    'MoneyManager: ' + reportTitle(report),
    // Whose phone it was does not help with that.
    ...reportFacts(report, today).slice(1).map((pair) => pair.join(': ')),
    ...report.place.map((step) => '  at ' + step),
  ].join('\n')

// Counts what the assistant uses, for everybody together. Room is taken before anything is sent.
const { randomUUID } = require('node:crypto')

const minute = 60000
const day = 1440 * minute
const only = { _id: 'groq' }
const empty = { rev: 0, calls: [], resting: [], left: [] }
const used = (calls) => calls.reduce((sum, { tokens }) => sum + tokens, 0)

/** `store.aibudget` is shared by every process, so a restart or a second tab cannot start a new allowance. */
function createBudget(store, limits, now = Date.now) {
  const read = async () => ({ ...only, ...empty, ...(await store.aibudget.findOne(only).lean()) })

  /** Changes the document only if nobody else did in the meantime, and tries again if somebody did. */
  async function change(make) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const old = await read()
      const since = new Date(now() - day)
      const { result, set } = make({
        ...old,
        calls: old.calls.filter((call) => call.at > since),
        resting: old.resting.filter(({ until }) => until > now()),
      })
      if (!set) return result
      const fresh = { ...set, rev: old.rev + 1 }
      try {
        const done = await store.aibudget.updateOne(
          { ...only, rev: old.rev },
          { $set: fresh },
          { upsert: old.rev === 0 }
        )
        if (done.matchedCount || done.upsertedCount) return result
      } catch (error) {
        if (error.code !== 11000) throw error
      }
    }
    return { refused: 'busy' }
  }

  /** Why there is no room, and until when, or nothing when there is. Each model is counted by itself. */
  function refusal({ calls: all, resting, left, off }, { model, tokens, automatic }) {
    const time = now()
    if (off) return { refused: 'off' }
    const rest = resting.find((x) => x.model === model || x.model === 'all')
    if (rest) return { refused: rest.reason, until: rest.until }
    const calls = all.filter((call) => call.model === model)
    const recent = calls.filter((call) => call.at > time - minute)
    const from = (list, span) => new Date((list[0]?.at.getTime() ?? time) + span)
    if (calls.length >= limits.callsPerDay || used(calls) + tokens > limits.tokensPerDay)
      return { refused: 'day', until: from(calls, day) }
    if (recent.length >= limits.callsPerMinute || used(recent) + tokens > limits.tokensPerMinute)
      return { refused: 'minute', until: from(recent, minute) }
    const said = left.find((x) => x.model === model)
    if (said?.requests === 0 && said.requestsReset > time)
      return { refused: 'day', until: said.requestsReset }
    if (said?.tokens < tokens && said.tokensReset > time)
      return { refused: 'minute', until: said.tokensReset }
    if (automatic) {
      // What the app does by itself never touches the second half of a day, so there is always room for a question.
      const own = all.filter((call) => call.automatic).length
      const low = calls.length * 2 >= limits.callsPerDay || used(calls) * 2 >= limits.tokensPerDay
      if (own >= limits.automaticPerDay || low) return { refused: 'automatic' }
    }
  }

  return {
    /** Takes room for one attempt. Gives its id, or why it may not be made. */
    reserve: (wish) =>
      change((state) => {
        const no = refusal(state, wish)
        if (no) return { result: no }
        const id = randomUUID()
        const { model, tokens, automatic } = wish
        const call = { id, at: new Date(now()), model, tokens, automatic: !!automatic }
        return {
          result: { id },
          set: { calls: [...state.calls, call], resting: state.resting, left: state.left },
        }
      }),

    /** Writes down what an attempt used. Without a reported number, the reserved one keeps counting. */
    settle: (id, { tokens, left, rest } = {}) =>
      change((state) => {
        const model = state.calls.find((x) => x.id === id)?.model
        return {
          result: {},
          set: {
            calls: state.calls.map((x) => (x.id === id ? { ...x, tokens: tokens ?? x.tokens } : x)),
            resting: rest
              ? [...state.resting.filter((x) => x.model !== (rest.model || model)), { model, ...rest }]
              : state.resting,
            left: left ? [...state.left.filter((x) => x.model !== model), { model, ...left }] : state.left,
          },
        }
      }),

    /** Switches all inference off or on for every process. Switching on also ends a rest. */
    power: (on) =>
      change((state) => ({
        result: {},
        set: { calls: state.calls, off: !on, resting: on ? [] : state.resting, left: on ? [] : state.left },
      })),

    async status() {
      const state = await read()
      const calls = state.calls.filter((call) => call.at > now() - day)
      return {
        off: !!state.off,
        /** What each model used in the last 24 hours. */
        used: (model) => {
          const own = calls.filter((call) => call.model === model)
          return { calls: own.length, tokens: used(own) }
        },
        automatic: calls.filter((call) => call.automatic).length,
        resting: state.resting.filter(({ until }) => until > now()),
        limits,
      }
    },
  }
}

module.exports = { createBudget }

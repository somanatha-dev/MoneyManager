// What the server answers, for the list of all requests and for the tests. Both apps rely on exactly this.
const { z, strict, id, day, month, ledger } = require('../services/validation')
const { schema: user } = require('../models/User')
const { schema: report } = require('../models/Report')
const { names } = require('../assistant/settings')
const { answer, parts, scope } = require('../assistant/shape')
const { bodies: accounts } = require('./accounts')
const { parts: usedParts } = require('../../../Frontend/src/domain/counted.js')
const { speeds } = require('../../../Frontend/src/domain/overview.js')
const { numbers, switches } = require('../../../Frontend/src/domain/rules.js')
const { kinds: stops } = require('../../../Frontend/src/domain/stopped.js')

const objectId = z.string().regex(/^[0-9a-f]{24}$/)
const secret = z.string().length(43)
const revision = z.int().min(0)
const done = strict({ ok: z.literal(true) })
const role = z.enum(user.path('role').enumValues)
const phone = z.string().regex(/^(\d{10})?$/)
const localTime = z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
/** Why AI gave nothing. The apps have words for each. */
const problem = z.string().min(1).max(20)

/**
 * Another address that the super admin entered. The owner says yes or no. Without an answer it counts from then on, if
 * nobody has used the account.
 */
const moving = strict({ email: z.email(), from: localTime }).optional()

const Me = strict({
  id: objectId,
  name: z.string(),
  phone,
  email: z.email(),
  role,
  revision,
  verified: z.boolean(),
  temporary: z.boolean(),
  moving,
})
const Person = strict({
  id: objectId,
  name: z.string(),
  email: z.email(),
  phone,
  on: z.boolean(),
  /** Nobody can use the account for a while, and what the person wrote about it. */
  stopped: strict({
    ...{ kind: z.enum(stops), since: localTime, until: day.optional(), words: z.string().optional() },
    review: strict({ text: z.string(), at: localTime }).optional(),
  }).optional(),
  invited: z.boolean(),
  temporary: z.boolean(),
  verified: z.boolean(),
  role,
  tint: z.string(),
  revision,
  moving,
  erasedOn: day.optional(),
  /** Still has a phone with version 1. Only said once there is a newer one. */
  oldApp: z.literal(true).optional(),
  /** The last day on which they used the app, on how many devices they are signed in, and the version of their phone app. */
  ...{ seen: day.optional(), devices: z.int().min(0).optional(), app: z.string().optional() },
})
const Preferences = accounts.preferences

const { kind, source, state } = Object.fromEntries(
  ['kind', 'source', 'state'].map((name) => [name, z.enum(report.path(name).enumValues)])
)
/** One mistake in one app, in short. */
const Report = strict({
  id: objectId,
  /** Whose app it was. Empty for the server's own mistakes, and for people who switched reports off. */
  who: z.string(),
  ...{ kind, source, state },
  ...{ what: z.string(), screen: z.string(), app: z.string(), system: z.string(), device: z.string() },
  count: z.int().min(1),
  ...{ first: localTime, last: localTime },
})
const WholeReport = Report.extend({ place: z.array(z.string()), note: z.string() })

// ---- The ledger

const Ledger = ledger
const { rows, cats, bills, goals, hints, reviewed: _, ...settings } = ledger.shape
const kinds = { rows, cats, bills, goals: goals.unwrap(), hints: hints.unwrap() }
/** What a device needs to follow a change, with nothing that stayed the same. */
const Changes = strict({
  ...kinds,
  removed: strict(Object.fromEntries(Object.keys(kinds).map((kind) => [kind, z.array(id)]))).partial(),
  reviewed: z.record(month, z.array(day)),
  settings: strict(settings).optional(),
})
/** Everything, only what changed, or nothing because nothing is new. */
const news = { ledger: Ledger.optional(), changes: Changes.optional() }
const News = strict(news)
/** All records as a file, which can be restored. */
const Backup = strict({ app: z.literal('MoneyManager'), saved: day, ledger: Ledger })
const Start = strict({ me: Me, preferences: Preferences, ...news, ledger: Ledger.nullish() })

// ---- The assistant

const Chat = strict({
  id: objectId,
  title: z.string(),
  updated: z.iso.datetime(),
  turns: z.int().min(0),
  scope,
})
const Turn = strict({
  id: objectId,
  key: z.string(),
  question: z.string().optional(),
  before: scope.optional(),
  state: z.enum(['running', 'done', 'stopped', 'failed']),
  answer: answer
    .extend({
      proposal: answer.shape.proposal
        .unwrap()
        .extend({ state: z.enum(['open', 'done', 'cancelled', 'expired']) })
        .optional(),
    })
    .optional(),
  revision: revision.optional(),
  at: z.iso.datetime(),
  useful: z.boolean().optional(),
})
/** Whether the super admin switched it off for this account or for everyone, and on which day it is on again. */
const switchedOff = { by: z.enum(['own', 'all']), until: day.optional() }
const Left = strict({ most: z.int().min(1), left: z.int().min(0), next: day })
const Assistant = strict({
  settings: strict(Object.fromEntries(names.map((name) => [name, z.boolean()]))),
  cloud: strict({
    ...{ ready: z.boolean(), reason: z.string(), hint: z.string().optional() },
    ...strict(switchedOff).partial().shape,
  }),
  /** How often AI can still help this person today. */
  left: strict({ answers: Left, help: Left }),
  dismissed: z.array(z.string()).optional(),
})
const Insight = strict({
  kind: z.enum(['good', 'watch', 'idea']),
  possible: z.boolean(),
  text: parts,
  figures: answer.shape.metrics.unwrap(),
})

/** How many reports somebody can still have this week, and from which day on there are new ones. */
const Exports = strict({
  left: z.int().min(0),
  most: z.int().min(1),
  next: day,
  /** Made in the last day. They can be had again, also as the other kind of file. */
  again: z.array(strict({ from: day, to: day })),
  /** Only while they are switched off. */
  off: strict(switchedOff).optional(),
})

// ---- What the super admin switched off or limited

const limits = z.partialRecord(z.enum(Object.keys(numbers)), z.int().min(1))
const Rules = strict({
  revision: z.int().min(0),
  off: z.partialRecord(z.enum(switches.map(({ id }) => id)), strict({ until: day.optional() })),
  most: limits,
  total: limits,
})
const used = z.partialRecord(z.enum(Object.keys(numbers)), z.int().min(0))
const RulesForAll = Rules.extend({
  used,
  /** Only those who have some of their own. */
  people: z.array(Rules.extend({ id: objectId })),
})
const RulesForOne = Rules.extend({ used })

/** Totals for the super admin page. There is nobody's name in them, except of somebody who asked for a review. */
const some = z.int().min(0)
const meter = { used: some, most: z.int().min(1) }
const Overview = strict({
  /** The first day that was counted, or nothing yet. */
  since: day.nullable(),
  /** `today`, `week` and `month` are those who used the app, and `yes` those who may be counted. */
  people: strict({ all: some, today: some, week: some, month: some, yes: some }),
  days: z.array(strict({ day, active: some, broke: some, refused: some, braked: some, failed: some })),
  weeks: z.array(strict({ from: day, active: some })),
  /** In the last 7 days. Without a number there are some, but fewer than five. Nothing while fewer than five said yes. */
  parts: strict(Object.fromEntries(usedParts.map(({ id }) => [id, some.nullable()]))).nullable(),
  limits: strict({
    ...{ answers: strict({ ...meter, reached: some }), help: strict({ ...meter, reached: some }) },
    reports: strict({ reached: some }),
  }),
  emails: strict(meter),
  space: strict(meter).optional(),
  speed: z.partialRecord(z.enum(speeds.map(({ id }) => id)), some),
  look: z.array(
    strict({
      id: z.string(),
      count: some.optional(),
      person: objectId.optional(),
      name: z.string().optional(),
    })
  ),
})

const schemas = {
  ...{
    Me,
    Person,
    Preferences,
    Report,
    WholeReport,
    Ledger,
    Changes,
    News,
    Start,
    Chat,
    Turn,
    Assistant,
    Insight,
    RulesForAll,
    RulesForOne,
    Overview,
  },
  Done: done,
  Error: strict({
    code: z.string().regex(/^[A-Z_]+$/),
    message: z.string().min(1),
    fields: z.array(z.string()).optional(),
    requestId: z.uuid(),
    retryable: z.boolean(),
    /** Only with SUSPENDED: what the person should know, and the ticket for what they can still do. */
    stopped: strict({
      ...{ ticket: secret, name: z.string(), until: day.optional(), words: z.string().optional() },
      /** What they have written already. */
      review: z.string().optional(),
      entries: z.boolean(),
    }).optional(),
  }),
  Meta: strict({
    requestId: z.uuid(),
    /** The clock in India, although it ends in "Z". Both apps set their own clock by it and expect it like this. */
    asOf: z.iso.datetime(),
    revision: revision.optional(),
    /** Sent back as `since` to hear only what is new. */
    mark: z.string().optional(),
    /** What to undo, or nothing when this cannot be undone. */
    operation: id.nullish(),
    replayed: z.boolean().optional(),
  }),
}

/** Where a code went. With `problem` it did not: too many today, or the email could not be sent. */
const codeSent = {
  to: z.string(),
  wait: z.int().min(0),
  problem: z.enum(['limit', 'mail']).optional(),
}
/** Some requests have a second good answer, by its status. */
const others = {
  'post /auth/sessions': {
    /** The password is right, and this device still needs a code. `spare` says whether there are codes on paper. */
    202: strict({ step: z.literal('code'), ticket: secret, ...codeSent, spare: z.boolean() }),
  },
  'delete /me': {
    /** The password is right, and nothing has happened yet. It also takes the code that was just sent. */
    202: strict({ step: z.literal('code'), ...codeSent }),
  },
}
/** The `data` of each answer. Everything that changes a ledger answers with `News`. */
const answers = {
  'get /app': strict({
    latest: strict({ version: z.string(), build: z.int().min(1) }).nullable(),
    minimum: strict({ build: z.int().min(0) }),
    url: z.string(),
    notes: z.string(),
  }),
  'get /auth/csrf': strict({ csrf: secret }),
  'post /auth/sessions': strict({ me: Me, token: secret.optional(), device: secret.optional() }),
  'post /auth/sessions/code': strict({ me: Me, token: secret.optional(), device: secret.optional() }),
  'post /me/apart': strict({ me: Me, token: secret.optional(), device: secret.optional() }),
  'post /auth/sessions/code/again': strict(codeSent),
  'post /auth/confirm': done,
  'get /me/recovery-codes': strict({ left: z.int().min(0) }),
  'post /me/recovery-codes': strict({ codes: z.array(z.string().length(19)).length(10) }),
  'get /auth/session': strict({ me: Me }),
  'delete /auth/session': done,
  'delete /auth/sessions': done,
  'get /auth/devices': strict({
    devices: z.array(
      strict({
        ...{ id: objectId, name: z.string(), channel: z.enum(['web', 'native']) },
        /** The version of the phone app. Version 1 does not say it. */
        app: z.string().optional(),
        ...{ first: localTime, seen: localTime, current: z.boolean() },
        /** Not signed in, but it needs no code until this day. */
        knownUntil: day.optional(),
      })
    ),
  }),
  'delete /auth/devices': done,
  'delete /auth/devices/:id': done,
  'post /auth/recovery': strict({ by: z.enum(['mobile', 'email']), wait: z.int() }),
  'post /auth/recovery/check': strict({ token: secret }),
  'post /auth/recovery/complete': strict({ ok: z.literal(true), device: secret.optional() }),
  'post /auth/email/confirm': done,
  'get /me': Me,
  'patch /me': Me,
  /** The day on which everything is erased for good. */
  'delete /me': strict({ erasedOn: day }),
  'put /me/address': Me,
  /** What the super admin did with one's own account. */
  'get /me/history': strict({
    events: z.array(
      strict({ id: objectId, action: z.string(), at: localTime, detail: z.string().optional() })
    ),
  }),
  'put /me/first-password': strict({ me: Me }),
  'put /me/password': done,
  'post /me/email-verifications': strict({ pending: z.literal(true) }),
  'get /me/preferences': Preferences,
  'patch /me/preferences': Preferences,
  'get /admin/people': strict({ people: z.array(Person) }),
  'post /admin/people': strict({ person: Person, password: z.string() }),
  'get /admin/people/:id': Person,
  ...Object.fromEntries(
    [
      ...['patch', 'delete', 'put /access', 'delete /sessions', 'post /restore', 'post /erase'],
      ...['put /address', 'delete /address', 'put /stopped'],
    ].map((action) => {
      const [method, path = ''] = action.split(' ')
      return [`${method} /admin/people/:id${path}`, strict({ person: Person })]
    })
  ),
  'put /admin/people/:id/password': strict({ person: Person, password: z.string() }),
  ...Object.fromEntries(
    ['/admin/history', '/admin/people/:id/history'].map((path) => [
      'get ' + path,
      strict({
        events: z.array(
          strict({
            ...{ id: objectId, by: z.string(), name: z.string(), action: z.string(), at: localTime },
            detail: z.string().optional(),
          })
        ),
      }),
    ])
  ),
  ...{ 'get /admin/rules': RulesForAll, 'patch /admin/rules': RulesForAll },
  ...{ 'get /admin/people/:id/rules': RulesForOne, 'patch /admin/people/:id/rules': RulesForOne },
  'post /auth/stopped/backup': Backup,
  'post /auth/stopped/review': done,
  'post /auth/stopped/leave': strict({ erasedOn: day }),
  /** Only for the super admin page. */
  'get /admin/overview': Overview,
  'get /admin/server': strict({
    version: z.string(),
    started: localTime,
    email: z.enum(['ok', 'off', 'failing', 'checking']),
    codes: z.enum(['email', 'mobile', '']),
    codesFor: z.string(),
    ai: strict({ ready: z.boolean(), reason: z.string(), hint: z.string().optional() }),
    app: z.string(),
  }),
  'post /reports': done,
  'get /admin/reports': strict({
    reports: z.array(Report),
    /** How much of the free database is used, in bytes. */
    space: strict({ used: z.int().min(0), most: z.int().min(1) }).optional(),
  }),
  'get /admin/reports/:id': WholeReport,
  'patch /admin/reports/:id': WholeReport,
  'delete /admin/reports/:id': done,
  'get /bootstrap': Start,
  'get /ledger/changes': News,
  'post /imports/validate': strict({
    importId: objectId,
    start: day,
    entries: z.int().min(0),
    bills: z.int().min(0),
    cash: z.int(),
    debt: z.int(),
    expense: z.int(),
  }),
  'get /exports': Exports,
  /** `file` is the whole file in base64, so that both apps can treat it like every other answer. */
  'post /exports': strict({ name: z.string(), type: z.string(), file: z.base64(), ...Exports.shape }),
  'get /assistant': Assistant,
  'patch /assistant/settings': Assistant,
  'post /assistant/turns': strict({ conversation: Chat.nullable(), turn: Turn, scope }),
  'post /assistant/turns/:id/explanation': strict({
    explain: z.enum(['done', 'none']),
    points: answer.shape.points,
    notice: problem.optional(),
  }),
  'put /assistant/turns/:id/feedback': strict({ useful: z.boolean().nullable() }),
  'post /assistant/insights': strict({
    items: z.array(Insight).nullish(),
    revision: revision.optional(),
    problem: problem.optional(),
  }),
  'get /assistant/conversations': strict({ conversations: z.array(Chat) }),
  'post /assistant/conversations/search': strict({ conversations: z.array(Chat) }),
  'get /assistant/conversations/:id': strict({
    conversation: Chat,
    turns: z.array(Turn),
    more: z.boolean(),
  }),
  'patch /assistant/conversations/:id': strict({ id: objectId, title: z.string() }),
  'delete /assistant/conversations': strict({ deleted: z.int().min(0) }),
  'delete /assistant/conversations/:id': strict({ deleted: z.literal(1) }),
  'post /assistant/proposals/:id/cancel': strict({ state: z.literal('cancelled') }),
  'put /assistant/dismissals/:key': strict({ key: z.string() }),
  'delete /assistant/dismissals/:key': done,
  'post /assistant/category': strict({ cat: id.nullable(), problem: problem.optional() }),
  'post /assistant/icon': strict({ icon: z.string().nullable(), problem: problem.optional() }),
  // The start of a form for each entry or bill, which the person still completes.
  'post /assistant/read': strict({
    items: z.array(z.record(z.string(), z.unknown())),
    problem: problem.optional(),
  }),
}
/** Answers that are not wrapped in `data` and `meta`. */
const plain = {
  'get /health/live': strict({
    live: z.literal(true),
    version: z.string(),
    email: z.enum(['off', 'checking', 'ok', 'failing']),
    you: z.string(),
  }),
  'get /health/ready': strict({ ready: z.boolean() }),
  'get /backups/export': Backup,
}

module.exports = { answers, others, plain, schemas }

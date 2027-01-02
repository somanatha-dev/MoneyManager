// Every request of the API, what it may say and what comes back. The list comes from the routes themselves.
// `npm run contract` writes it to openapi.json, and the tests check every single answer with `checkAnswer`.
const { writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { createApp } = require('../app')
const { z, strict } = require('../services/validation')
const { rules, startLedger } = require('../services/money')
const { password } = require('../services/identity')
const { bodies: people } = require('../services/people')
const { bodies: reports } = require('../services/reports')
const { bodies: controls } = require('../services/rules')
const { bodies: stopped } = require('../services/stopped')
const { bodies: assistant } = require('../controllers/assistant')
const { bodies: files } = require('../controllers/exports')
const { bodies: accounts } = require('./accounts')
const { answers, others, plain, schemas } = require('./answers')

/** What each request may say, by method and path. */
const bodies = {
  'post /auth/sessions': accounts.login,
  'post /auth/sessions/code': accounts.signInCode,
  'post /auth/sessions/code/again': accounts.codeAgain,
  'post /auth/confirm': accounts.confirm,
  'post /auth/email/confirm': accounts.verified,
  'post /auth/stopped/backup': stopped.backup,
  'post /auth/stopped/review': stopped.review,
  'post /auth/stopped/leave': stopped.leave,
  'post /auth/recovery': accounts.recovery,
  'post /auth/recovery/check': accounts.code,
  'post /auth/recovery/complete': accounts.recovered,
  'post /me/email-verifications': accounts.address,
  'put /me/first-password': accounts.firstPassword,
  'put /me/password': accounts.newPassword,
  'patch /me': accounts.me,
  'delete /me': accounts.leave,
  'put /me/address': accounts.newAddress,
  'post /me/apart': accounts.apart,
  'patch /me/preferences': accounts.preferences,
  'post /admin/people': people.create,
  'patch /admin/people/:id': people.edit,
  'put /admin/people/:id/access': people.access,
  'put /admin/people/:id/stopped': people.stop,
  'patch /admin/people/:id/rules': controls.change,
  'patch /admin/rules': controls.change,
  'put /admin/people/:id/address': people.address,
  'put /admin/people/:id/password': people.password,
  'post /reports': reports.report,
  'patch /admin/reports/:id': reports.change,
  'post /ledger': startLedger.input,
  ...Object.fromEntries(Object.entries(rules).map(([route, rule]) => [route, rule.input])),
  'post /exports': files.make,
  'patch /assistant/settings': assistant.settings,
  'post /assistant/turns': assistant.turn,
  'put /assistant/turns/:id/feedback': assistant.feedback,
  'patch /assistant/conversations/:id': assistant.rename,
  'post /assistant/conversations/search': assistant.search,
  // The same details as POST /entries/batch, /bills/batch, /goals, /hints or PATCH /plan, by the kind of proposal.
  'post /assistant/proposals/:id/confirm': z.object({}).loose(),
  'post /assistant/insights': assistant.insights,
  'post /assistant/category': assistant.category,
  'post /assistant/icon': assistant.icon,
  'post /assistant/read': assistant.read,
  'post /imports/validate': z.object({}).loose(),
  'post /imports/:importId/commit': strict({ confirmed: z.literal(true) }),
}
const queries = {
  '/bootstrap': ['since'],
  '/ledger/changes': ['since'],
  '/assistant/conversations/:id': ['before'],
}
const statuses = {
  'post /auth/sessions': 201,
  'post /auth/sessions/code': 201,
  'post /auth/sessions/code/again': 202,
  'post /me/recovery-codes': 201,
  'post /me/apart': 201,
  'post /exports': 201,
  'post /auth/recovery': 202,
  'post /admin/people': 201,
  'post /reports': 202,
  'post /ledger': 201,
  'post /imports/:importId/commit': 201,
}
const isFree = (method, path) =>
  path.startsWith('/health/') ||
  ['/app', '/auth/csrf'].includes(path) ||
  (method === 'post' && path.startsWith('/auth/') && path !== '/auth/confirm')
/** What changes a ledger needs its revision and a key. The rest of the assistant does not. */
const isSave = (method, path) =>
  method !== 'get' &&
  !/^\/(me|admin|auth|reports|exports)\b/.test(path) &&
  path !== '/imports/validate' &&
  (!path.startsWith('/assistant') || path.endsWith('/confirm'))

/** All requests, as the server itself knows them. */
function listRequests() {
  const app = createApp({}, { origin: 'http://127.0.0.1:4080' })
  const api = app.router.stack.find((layer) => layer.handle.stack).handle.stack
  return api.flatMap(({ route }) =>
    [route?.path ?? []].flat().map((path) => {
      const [method] = Object.keys(route.methods)
      const name = method + ' ' + path
      const save = isSave(method, path)
      return {
        ...{ name, method, path, save, free: isFree(method, path) },
        /** A change of a record that says which version of it was seen. */
        versioned:
          save ||
          ['post /imports/validate', 'patch /me'].includes(name) ||
          (method !== 'get' && /^\/admin\/(people\/|rules$)/.test(path)),
        params: [...path.matchAll(/:(\w+)/g)].map(([, param]) => param),
        body: bodies[name],
        answer: answers[name] ?? (save ? schemas.News : undefined),
        plain: plain[name],
        others: others[name] ?? {},
        status: statuses[name] ?? 200,
      }
    })
  )
}
const requests = listRequests()

// ---- Checking an answer

const expectedOf = ({ plain, answer }) => plain ?? strict({ data: answer, meta: schemas.Meta })
const refused = strict({ error: schemas.Error })
const patterns = requests
  .map((request) => ({ ...request, pattern: new RegExp('^' + request.path.replace(/:\w+/g, '[^/]+') + '$') }))
  // "/bills/batch" before "/bills/:id".
  .sort((a, b) => a.params.length - b.params.length)

/** Throws if an answer is not what `openapi.json` promises. `path` comes without "/api/v1". */
function checkAnswer(method, path, status, body) {
  const [address] = path.split('?')
  const request = patterns.find((x) => x.method === method.toLowerCase() && x.pattern.test(address))
  const good = status < 400
  const other = request?.others[status]
  const expected = other ? { answer: other } : request
  const { success, error } = (good && request ? expectedOf(expected) : refused).safeParse(body)
  const problem =
    good && !request
      ? 'is not in the list of requests'
      : good && !other && status !== request.status
        ? `answers with ${status} instead of ${request.status}`
        : !success && 'answers with something else than promised: ' + z.prettifyError(error)
  if (problem) throw Error(`${method.toUpperCase()} ${address} ${problem}`)
}

// ---- Writing the list

/** Shapes that several answers share are written down once, and named everywhere else. */
const known = z.registry()
for (const [id, schema] of Object.entries(schemas)) known.add(schema, { id })
const place = '#/components/schemas/'
function shared() {
  const all = z.toJSONSchema(known, { unrepresentable: 'any', uri: (id) => place + id }).schemas
  return Object.fromEntries(
    Object.entries(all).map(([name, { $schema: _, $id: __, id: ___, ...shape }]) => [name, shape])
  )
}
function content(schema, io = 'output') {
  const all = z.toJSONSchema(schema, { io, unrepresentable: 'any', metadata: known })
  const { $schema: _, $defs: __, ...shape } = all
  const text = JSON.stringify(shape).replaceAll('"#/$defs/', `"${place}`)
  return { 'application/json': { schema: JSON.parse(text) } }
}

function parameters({ method, path, params, save, versioned }) {
  const list = params.map((name) => ({ name, in: 'path', required: true }))
  if (method === 'get')
    for (const name of queries[path] ?? []) list.push({ name, in: 'query', required: false })
  else list.push({ name: 'X-CSRF-Token', in: 'header', required: false })
  if (versioned) list.push({ name: 'If-Match', in: 'header', required: true })
  if (save) list.push({ name: 'Idempotency-Key', in: 'header', required: true })
  return list.map((parameter) => ({ ...parameter, schema: { type: 'string' } }))
}
function describe() {
  const paths = {}
  for (const request of requests) {
    const { method, path, free, save, body, status } = request
    const address = path.replace(/:(\w+)/g, '{$1}')
    paths[address] ??= {}
    paths[address][method] = {
      tags: [path.split('/')[1]],
      security: free ? [] : [{ session: [] }, { native: [] }],
      parameters: parameters(request),
      ...(body ? { requestBody: { required: true, content: content(body, 'input') } } : {}),
      responses: {
        [status]: {
          description: save ? 'What changed, the new revision, and a mark to catch up from' : 'Success',
          content: content(expectedOf(request)),
        },
        ...Object.fromEntries(
          Object.entries(request.others).map(([status, answer]) => [
            status,
            { description: 'One more step is needed', content: content(expectedOf({ answer })) },
          ])
        ),
        default: {
          description: 'Structured error with code, message and request ID',
          content: content(refused),
        },
      },
    }
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'MoneyManager REST API',
      version: '1.0.0',
      description:
        'Integer paise and IST dates. Browser writes require the CSRF header. Native login uses X-Client: native, and X-App says which app it is, such as "android 2.0.0 (12)". A browser can be signed in to several accounts: each has a cookie named mm_sid_ and its id, and X-Account says which one a request is for. Routes under /admin are only for the super admin, whose account has no money in it, and the routes about money are for everybody else. See Backend/README.md for permissions and retry rules.',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        session: { type: 'apiKey', in: 'cookie', name: 'mm_sid' },
        native: { type: 'http', scheme: 'bearer' },
      },
      schemas: shared(),
    },
    paths,
  }
}
const written = () => JSON.stringify(describe(), null, 2) + '\n'
const file = resolve(__dirname, '../../openapi.json')

if (require.main === module) {
  writeFileSync(file, written())
  console.log(requests.length, 'operations documented')
}
module.exports = { checkAnswer, file, requests, written }

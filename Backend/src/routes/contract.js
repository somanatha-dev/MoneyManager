// Build the OpenAPI route list directly from the Express routers. Run with npm run contract.
const { createApp } = require('../app')
const { writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { z, strict } = require('../services/validation')
const { rules, startLedger } = require('../services/money')
const { password, email, name, phone } = require('../services/identity')
const { bodies: people } = require('../services/people')
const { bodies: assistant } = require('../controllers/assistant')
const token = z.string().length(43)
const bodies = {
  'post /auth/sessions': strict({ email, password }),
  'post /auth/email/confirm': strict({ token }),
  'post /auth/recovery': strict({ email }),
  'post /auth/recovery/check': strict({ email, code: z.string().regex(/^\d{6}$/) }),
  'post /auth/recovery/complete': strict({ token, password }),
  'post /me/email-verifications': strict({ email, currentPassword: password }),
  'put /me/first-password': strict({ password }),
  'put /me/password': strict({ password, currentPassword: password }),
  'patch /me': strict({ name, phone }).partial(),
  'patch /me/preferences': strict({
    dayFirst: z.boolean(),
    showDay: z.boolean(),
    showInsights: z.boolean(),
    chart: z.enum(['Pace', 'Priority', 'Money flow']),
  }).partial(),
  'post /admin/people': people.create,
  'patch /admin/people/:id': people.edit,
  'put /admin/people/:id/access': people.access,
  'put /admin/people/:id/password': people.password,
  'put /admin/people/:id/role': people.role,
  'post /ledger': startLedger.input,
  ...Object.fromEntries(Object.entries(rules).map(([route, rule]) => [route, rule.input])),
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
const paths = {}
const app = createApp({}, { origin: 'http://127.0.0.1:4080' })
const stack = app.router.stack.find((s) => s.handle.stack).handle.stack
const queries = {
  '/bootstrap': 'since',
  '/ledger/changes': 'since',
  '/assistant/conversations/:id': 'before',
}
/** What changes a ledger needs its revision and a key. The rest of the assistant does not. */
const outside = (path) => path.startsWith('/assistant') && !path.endsWith('/confirm')
for (const { route } of stack.filter((s) => s.route)) {
  for (const raw of [route.path].flat()) {
    const method = Object.keys(route.methods)[0],
      path = raw.replace(/:(\w+)/g, '{$1}')
    const op = method + ' ' + raw,
      schema = bodies[op]
    const free =
      raw.startsWith('/health/') || raw === '/auth/csrf' || (method === 'post' && raw.startsWith('/auth/'))
    const mutation =
      method !== 'get' && !/^\/(me|admin|auth)\b/.test(raw) && raw !== '/imports/validate' && !outside(raw)
    const params = []
    function param(name, where = 'header', required = true) {
      params.push({ name, in: where, required, schema: { type: 'string' } })
    }
    for (const match of raw.matchAll(/:(\w+)/g)) param(match[1], 'path')
    if (method === 'get' && queries[raw]) for (const q of queries[raw].split(' ')) param(q, 'query', false)
    if (method !== 'get') param('X-CSRF-Token', 'header', false)
    if (
      mutation ||
      raw === '/imports/validate' ||
      op === 'patch /me' ||
      (method !== 'get' && raw.startsWith('/admin/people/'))
    )
      param('If-Match')
    if (mutation) param('Idempotency-Key')
    const data = schema ? z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) : null
    if (data) delete data.$schema
    const created = [
      'post /auth/sessions',
      'post /admin/people',
      'post /ledger',
      'post /imports/:importId/commit',
    ]
    const status = created.includes(op) ? 201 : op === 'post /auth/recovery' ? 202 : 200
    paths[path] ??= {}
    paths[path][method] = {
      tags: [raw.split('/')[1]],
      security: free ? [] : [{ session: [] }, { native: [] }],
      parameters: params,
      ...(data ? { requestBody: { required: true, content: { 'application/json': { schema: data } } } } : {}),
      responses: {
        [status]: {
          description: mutation ? 'What changed, the new revision, and a mark to catch up from' : 'Success',
        },
        default: { description: 'Structured error with code, message and request ID' },
      },
    }
  }
}
const spec = {
  openapi: '3.1.0',
  info: {
    title: 'MoneyManager REST API',
    version: '1.0.0',
    description:
      'Integer paise and IST dates. Browser writes require the CSRF header. Native login uses X-Client: native. Admin routes require an admin, and some of them the super admin. See Backend/README.md for permissions and retry rules.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      session: { type: 'apiKey', in: 'cookie', name: 'mm_sid' },
      native: { type: 'http', scheme: 'bearer' },
    },
  },
  paths,
}
writeFileSync(resolve(__dirname, '../../openapi.json'), JSON.stringify(spec, null, 2) + '\n')
console.log(
  Object.values(paths).reduce((n, r) => n + Object.keys(r).length, 0),
  'operations documented'
)

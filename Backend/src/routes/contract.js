// Build the OpenAPI route list directly from the Express routers. Run with npm run contract.
const { createApp } = require('../app')
const { writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { z, strict } = require('../services/validation')
const { rules, startLedger } = require('../services/money')
const { identity, password, email } = require('../services/identity')
const token = z.string().length(43),
  role = z.enum(['Admin', 'Member'])
const credentials = strict({ token, password })
const bodies = {
  'post /auth/sessions': strict({ email, password }),
  'post /auth/setup': identity.extend({ password, token }),
  'post /auth/email/confirm': strict({ token }),
  'post /auth/recovery/complete': credentials,
  'post /auth/invitations/accept': credentials,
  'post /me/email-verifications': strict({ email, currentPassword: password }),
  'put /me/password': strict({ password, currentPassword: password }),
  'patch /me': strict({ name: identity.shape.name, phone: z.string().max(20) }).partial(),
  'patch /me/preferences': strict({
    dayFirst: z.boolean(),
    showDay: z.boolean(),
    showInsights: z.boolean(),
    chart: z.enum(['Pace', 'Priority', 'Money flow']),
  }).partial(),
  'post /admin/people': identity.extend({ role: role.optional() }),
  'put /admin/people/:id/access': strict({ on: z.boolean() }),
  'put /admin/people/:id/role': strict({ role }),
  'post /ledger': startLedger.input,
  ...Object.fromEntries(Object.entries(rules).map(([route, rule]) => [route, rule.input])),
  'post /imports/validate': z.object({}).loose(),
  'post /imports/:importId/commit': strict({ confirmed: z.literal(true) }),
}
const paths = {}
const app = createApp({}, { origin: 'http://127.0.0.1:4080' })
const stack = app.router.stack.find((s) => s.handle.stack).handle.stack
const queries = { '/bootstrap': 'since', '/ledger/changes': 'since', '/admin/people': 'q' }
for (const { route } of stack.filter((s) => s.route)) {
  for (const raw of [route.path].flat()) {
    const method = Object.keys(route.methods)[0],
      path = raw.replace(/:(\w+)/g, '{$1}')
    const op = method + ' ' + raw,
      schema = bodies[op]
    const free =
      raw.startsWith('/health/') || raw === '/auth/csrf' || (method === 'post' && raw.startsWith('/auth/'))
    const mutation = method !== 'get' && !/^\/(me|admin|auth)\b/.test(raw) && raw !== '/imports/validate'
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
    const status = [
      'post /auth/sessions',
      'post /admin/people',
      'post /ledger',
      'post /imports/:importId/commit',
    ].includes(op)
      ? 201
      : 200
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
      'Integer paise and IST dates. Browser writes require the CSRF header. Native login uses X-Client: native. Admin routes require Admin. See Backend/README.md for permissions and retry rules.',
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

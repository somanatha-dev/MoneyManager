# MoneyManager backend implementation plan

> This is the plan from before the backend was built. How it works now is in [README.md](README.md).

**Status — design for approval.** No implementation, secret rotation, database writes, frontend edits or mobile work in this phase. Baseline is the web tree at `39b6157`. Recheck the latest changes before coding. This document belongs in the existing Backend directory.

## 1. What the running web app requires

Read the paths below relative to `Frontend/src`. I inspected the seven hash pages at 1440 × 900 and 390 × 844 against the running Vite app in disposable Chrome contexts. The existing 51 frontend unit tests passed. These results establish a baseline only.

| Source | Actual behavior to preserve | Backend implication |
|---|---|---|
| `app/App.jsx`, `app/context.js`, `app/Ledger.jsx`, `app/Shell.jsx` | Hash navigation, local demo and personal workspaces, drafts, hidden amounts, undo, cross-tab protection | Keep the same state shape and route names. Resolve identity before loading any online ledger. |
| `features/home/{Hero,QuickAdd,DayCard,Upcoming}.jsx`, `domain/allowance.js` | Daily spending allowance, quick category creation, daily review, reminders | One atomic expense plus optional category, daily review invalidation, accurate server clock |
| `features/entry/useEntry.js`, `CategoryList.jsx`, `domain/categories.js` | Six entry types, duplicate warning, Save + next, custom icons, archives, category defaults and manual priority | Validate per type, preserve row snapshots and prevent duplicate submissions |
| `features/activity/{Activity,Calendar,Search,Review}.jsx` | Date selection, ledger-wide search, filters, daily confirmation and snooze | Stable order, previous dates retained, changed days lose review status |
| `features/plan/{Plan,PlanForm,LimitCard,Loan}.jsx`, `features/settings/Start.jsx` | Blank setup, opening cash, salary received, effective-dated plans, investment transfers and loan balance | Atomic setup, one salary per eligible month, repayments linked to the original borrowing |
| `features/bills/{AddBill,EditBill,BillStack,BillDetails,Payment}.jsx`, `domain/bills.js` | Recurrence, changes to one or future bills, reminders, history, skipped and missed dates, early payment, links and refills | Immutable occurrence identity, retained series history, one source of spending |
| `features/reports/Reports.jsx`, `domain/{chartData,insights,model}.js` | Everyday spending, priorities, category changes, money flow, comparisons, entry drill-downs | Consistent current and previous periods from the same committed revision |
| `features/profile/`, `domain/people.js`, `app/hooks.js` | Local sample identity, editable contact data, invitations, roles, access switch with Undo, password mock and simulated sign-out | Real authentication, separate administrative metadata and strict financial privacy |
| `domain/storage.js`, `features/settings/` | Version 2 ledger, earlier files, local backup/replace, Home settings and nightly reminders | Explicit, reversible import with validation. Keep device privacy local. |
| `features/preview/` | Disposable sample assistant, chat, goals and proposals | No backend routes or personal financial data for this experience |

### Decisions before coding

1. Keep the existing Express application as one CommonJS service. Retain the stock web rendering, navigation, selectors, charts, theme and form layouts. Use one versioned JSON contract across web and future React Native. Leave `Frontend-Mobile` to its current developer.
2. Use one private personal ledger per active user. Keep the existing demo, simulated identities and preview local. Never take account identity, ownership, role or authentication from localStorage. Do not expose a real admin action under a sample identity.
3. Use invitation-only access to match People. Provision the first admin via a one-time local maintenance command with an interactive secret, no public bootstrap or default password. No public registration, account deletion, shared ledgers, external bank access, AI services or deployment.
4. Keep online writes server-confirmed. No disconnected queue in v1. An offline save preserves the draft and explains the retry. The separate local demo remains usable.
5. Keep the current frontend frozen through backend development. Real login, invite redemption and password reauthentication are missing. A one-click “Sign in again” cannot authenticate. Prefer minimal backend-served account forms outside the existing app shell, returning to a fixed allowlisted app URL. Later wiring needs explicit permission for Axios, data hooks, save callers and inaccurate sample-only text. If no web files may change, stop at a tested API and separate Axios contract tests. The unchanged browser build cannot send REST requests by itself.

## 2. Environment and structure

- Inspected Node 22.17.0, Express 5.3.0, Mongoose 9.13.6 and dotenv 18.0.10. `server.js` and `src/app.js` are empty. The existing five source folders are empty. The test script is a placeholder. React Router is installed on the backend and has no server role. Avoid dependency cleanup unrelated to the task.
- **Credential warning.** Git tracks `Backend/.env` with a nonempty JWT_TOKEN setting. A local remote-tracking ref also has history for this file. No value was printed. Treat that credential as exposed. Revoke or rotate wherever used before any real integration. Never use its old value as a signing or session key. The root ignore file already lists these paths, but 1,769 backend dependency files are tracked too. Plan a separate reviewed index-only cleanup, preserving local files, with a placeholder-only `.env.example`. Do not rewrite history or force push. [GitHub remediation guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- Local `127.0.0.1:27017` answered a metadata-only hello as standalone. No collections were inspected. Multi-document financial writes require a transaction-capable MongoDB replica set. Use a separate development replica set with its own ports and data folders, or a designated Atlas development database. Leave the existing service and its data alone. Run a transaction capability check before enabling financial writes. No fallback to partial writes. [MongoDB transaction prerequisites](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)
- Proposed runtime settings include `NODE_ENV`, `PORT`, `MONGODB_URI`, `WEB_ORIGIN`, `PUBLIC_APP_URL`, session lifetime and secret configuration where needed. Use loopback development defaults for nonsecrets only. Keep test and development databases separate. Refuse test teardown outside a unique disposable test database. No secrets in Vite, error responses or logs.

| Existing path | Responsibility once approved |
|---|---|
| `server.js` | Load and validate config, connect, verify topology and indexes, listen, drain and close |
| `src/app.js` | Construct the app without listening, apply limits, origin policy, route mounting and terminal error handling |
| `src/db/` | Connection, schemas, indexes, version migrations, first-admin provisioning and session-aware database operations |
| `src/middlewares/` | Request ID, limits, authentication, CSRF, admin checks, validation, conditional writes, sanitized errors |
| `src/routes/` | Express routers by domain, explicit method, access policy and validation per operation |
| `src/controllers/` | Decode validated inputs, call services, serialize permitted response fields and status |
| `src/services/` | Identity, ledger, entries, bills, review, reports, imports, undo and transaction coordination |

Keep models directly in `src/db/`. Use the current package and lockfile. Future tests can sit beside modules as `*.test.js` with Node's test runner. No parallel project or client framework on the server.

## 3. Access contract

| User state | UI and API access |
|---|---|
| Guest | Demo and preview only. Public health, session creation and token redemption. No personal data during session resolution. |
| Active Member | Own Profile, Home, Activity, Plan, Bills, Reports, settings and backups. Block direct `#People` and administrative dialogs. |
| Active Admin | Same private owner permissions, plus People metadata and access administration. No other user's balances, ledger existence, backup, entries, reports or password secrets. |
| Invited, suspended, expired or revoked | No financial access. A valid invitation permits only enrollment. Disabling access keeps all records and invalidates sessions. Undo restores eligibility, never a revoked session. |

The current `protectedDialogs` list protects what is shown while amounts are hidden. It provides no API authorization. Every service must derive the owner from the authenticated session, add owner scope to reads, updates, joins, nested references and exports, and return 404 for an inaccessible object. Reject client-supplied ownership, role and computed financial fields in ledger requests. Protect routes by default with an explicit public allowlist. [OWASP object authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)

**Proposed sessions.** Use opaque, revocable, random session credentials with only digests stored on the server. Web uses a host-only HttpOnly, SameSite cookie, Secure over HTTPS. Use a same-origin development proxy or narrowly allow the exact Vite origin with credentials. Verify Origin and a session-bound anti-CSRF header for browser mutations, including a pre-login guard. Native can later use a separately issued, device-bound session via Authorization Bearer and OS secure storage with the same permission checks. No bearer token in browser storage or query strings. Enforce idle and absolute expiry at request time. Revoke on sign-out, disablement and password reset. Recheck account state and role on every request. [Session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

**Account safeguards.** Hash passwords with Argon2id using a supported library. Throttle sign-in and recovery, avoid account enumeration and require recent authentication for password, email, sensitive admin and restore actions. Verify changes to the recovery address before use. Enforce case-insensitive unique email, prevent self-disable and keep at least one enabled, enrolled admin under concurrent requests using a shared administrative revision. [Password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

**Important privacy decision.** A copyable reset link that logs into an existing account would let an admin read that person's finances. Keep copyable, expiring, single-use enrollment links for empty accounts. For an existing account the admin action can only initiate recovery. Deliver the actual secret to an independently verified owner channel. A copied link alone must confer no access. Store token digests with purpose, expiry, subject and used/revoked state. Replace older tokens on reissue. Use a fake inbox in tests and leave external delivery disabled until a channel is chosen. [Recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

## 4. Proposed REST contract

All paths below are relative to `/api/v1`. These are planned routes. Public endpoints are intentionally few. Personal endpoints mean an authenticated active owner, including admins acting on their own data. Session and admin routes have independent permissions and revision checks. Use JSON with stable string IDs.

| Access | Method and path | Behavior |
|---|---|---|
| Public | `GET /health/live`, `GET /health/ready` | Minimal 200 or 503, no infrastructure details |
| Public | `GET /auth/csrf`, `POST /auth/sessions` | Establish anti-CSRF context, authenticate, rotate session identity |
| Limited by token | `POST /auth/invitations/accept`, `POST /auth/recovery/complete` | Consume token and set password atomically. Sign in normally afterward. |
| Session | `GET /auth/session`, `DELETE /auth/session`, `DELETE /auth/sessions` | Current account and permissions, sign out here or revoke all |
| Session | `GET /me`, `PATCH /me`, `PUT /me/password`, `POST /me/email-verifications` | Contact details, verified email changes and password change. Reject role edits. |
| Admin | `GET /admin/people`, `POST /admin/people`, `GET /admin/people/:id` | Search, eligibility counts, safe profile projection, create invitation |
| Admin | `PUT /admin/people/:id/access`, `PUT /admin/people/:id/role` | Set explicit state with person revision. No blind toggle. Access Undo is a conditional inverse operation. |
| Admin | `POST /admin/people/:id/invitations`, `POST /admin/people/:id/recovery` | Reissue pending invite or initiate owner-only recovery |
| Personal | `GET /bootstrap`, `POST /ledger` | Resolve ledger presence, account preferences, server time and revision. Create once with empty or guided setup. |
| Personal | `GET /ledger/snapshot`, `GET /ledger/revision` | Hydrate the existing v2 shape at one revision. Check freshness on focus, resume or subsequent navigation. |
| Personal | `GET /entries`, `GET /entries/:id`, `POST /entries`, `PATCH /entries/:id`, `DELETE /entries/:id` | All six transaction types. A copy is a new POST. Optional inline category creation, repayment linkage and day invalidation in one commit. |
| Personal | `POST /entries/search`, `GET /loans`, `GET /loans/:id` | Private search body for free text, filters, open loans, repayment timeline and outstanding principal |
| Personal | `GET /categories`, `POST /categories`, `PATCH /categories/:id` | Create, rename, icon, priority default, fixed flag, archive or restore. Historical rows remain accessible. |
| Personal | `GET /plan?month=YYYY-MM`, `PATCH /plan` | Effective rate, budget, reserve, opening and included salary. Apply all submitted sections together using each section's effective month. |
| Personal | `GET /reviews?from=…&to=…`, `PUT /reviews/:date`, `PUT /settings/reminder` | Day status, explicit completion including zero spend, nightly time and enabled flag |
| Personal | `GET /me/preferences`, `PATCH /me/preferences` | Home layout and other account preferences. Keep privacy, theme, workspace choice, prompt delivery and snooze local per device and identity. |
| Personal | `GET /bills`, `POST /bills`, `GET /bills/:seriesId`, `GET /bill-groups/:groupId/payments` | Schedules, create from scratch or a prior entry, history across revisions |
| Personal | `GET /bill-occurrences`, `PATCH /bills/:seriesId/occurrences/:original` | Due and overdue dates, override amount/date, dismiss reminder or skip one |
| Personal | `POST /bills/:seriesId/revisions`, `POST /bills/:seriesId/pause`, `POST /bills/:seriesId/resume`, `POST /bills/:seriesId/end` | Change this and future slots, preserve outstanding dates and old payments |
| Personal | `POST /bills/:seriesId/payment-matches`, `POST /bills/:seriesId/payments` | Find likely matches. Supply original date for scheduled bills. Choose one of new payment or existing expense ID. Refills omit the original date. |
| Personal | `GET /home`, `GET /activity`, `GET /reports` | Consistent summaries for the selected day or period. Include exact range, comparison bounds, row filters, totals and revision. Serve the existing charts without persisting chart values. |
| Personal | `GET /backups/export`, `POST /imports/validate`, `POST /imports/:id/commit` | Compatible JSON, dry-run summary, explicitly approved initial import or replacement |
| Personal | `POST /operations/:id/undo` | Reverse the most recent eligible operation at its committed revision, once |

**Wire conventions**

- Responses use `{data, meta:{revision, requestId, asOf}}` as appropriate. Mutations return authoritative changed records, invalidated days, removed IDs and optional undo metadata. Return a refetch instruction for large changes. Authentication and admin responses are separate allowlisted projections.
- Errors use `{error:{code, message, fields, requestId, retryable}}`. Use 400 malformed, 401 unauthenticated, 403 forbidden, 404 absent or outside owner, 409 domain conflict, 412 stale revision, 413 too large, 422 field validation, 428 missing precondition, 429 throttled, 503 unavailable. Never include input notes, tokens, stack traces or DB messages.
- Use strict allowlisted request objects and field lengths, normalized names and emails, valid ISO calendar dates, validated 24-hour times, finite bounded integers, bounded pagination and date ranges. Reject operator keys, unexpected fields, duplicate IDs and inconsistent references. No raw user-provided database filters.
- Entries order by descending date, time and a stable insertion tie-breaker. Cursor is scoped to owner, revision and filters. Match `q, bill, type, cat, level, from, to`. Search includes bill name, note, category, type, date, priority and formatted amount where visible. Keep sensitive search out of URLs and logs. Query results include total matches even when showing the newest 40.
- Examples use fictional IDs. A ₹120 expense sends `{type:"expense",amount:12000,date:"2026-12-27",time:"13:10",cat:"food",level:1,fixed:false,note:"Lunch"}`. A link sends `{original:"2026-12-29",existingEntryId:"entry-17"}`. Never accept a second amount on a link or a client-computed balance.

## 5. MongoDB model and financial integrity

Use explicit Mongoose schemas and separate collections for growing histories. A ledger has a stable owner and an active data generation. Each financial lookup includes ledger and generation derived on the server. Retain existing string identifiers, including built-in categories and legacy references, independent of internal MongoDB IDs. All financial unique keys below include that scope.

| Collection | Fields and critical indexes |
|---|---|
| users, sessions, tokens | Normalized email unique, display name, phone, role, enrollment, enabled, credential version, password digest. Unique token digests, session owner index, expiry cleanup. Enforce expiration before use. |
| ledgers | Unique owner, active generation, revision, opening paise, included salary month, tracking start, reminder settings, schema version. Version opening and reminder fields with the generation on restore. |
| entries | ID, date, time, sequence, type, amount, note, cat, level, fixed, due, loan, bill snapshot. Unique ID, date/time/sequence, category/date, loan, bill group/date indexes. Partial unique salary month and partial unique linked bill key. |
| categories | Unique ID and normalized name including archives, icon, tint, default level, fixed flag, archive flag |
| rates, plans | Independent unique effective month per collection. Salary/payday, budget, fixed reserve and fixed day. Allow zero and unset distinctly. |
| billSeries, billOverrides | Unique series ID, group index, template, status, name, start, anchor, interval, end, amount, variable, lead, category and priority. Unique override by series and original date. |
| reviews, preferences | Unique day per ledger generation, unique preferences per user. Absence of a review means unchecked. |
| operations, imports, audit | Owner-scoped idempotency key, request digest, result revision and short-lived inverse data. Owner-scoped staged import, expiry and expected revision. Minimal administrative audit events, no notes, amounts or secrets in application logs. |

Use database constraints alongside validation. A partial unique index applies only to the selected entries, so ordinary expenses can share a month and unlinked entries can omit bill keys. [MongoDB partial indexes](https://www.mongodb.com/docs/manual/core/index-partial/)

**Write protocol**

1. Authenticate, authorize, validate body and references. For ledger mutations require the loaded revision via `If-Match` and a per-intent `Idempotency-Key`. Initial creation uses a unique owner and create-only precondition. Reuse the exact key and body after ambiguous timeouts.
2. In a Mongo session transaction, check the owner-scoped operation record first. Same request returns its committed result even after a lost response. Same key with another payload returns conflict. Compare and increment the ledger revision conditionally. Two simultaneous repayments or reviews cannot both validate against the same stale state.
3. Read required records in that transaction. Calculate validated deltas, apply them, record undo information and the operation result, then commit. If a unique race or retry occurs, resolve the original outcome before reporting success. No external side effects inside retryable transaction callbacks.
4. The client accepts a result only for the current user, workspace and revision. Older responses cannot roll the UI back. A competing edit gets a refresh and explicit retry with the draft retained. On timeout, reconcile before creating another request. Keep operation records longer than the allowed retry window.
5. Undo uses the specific operation ID and revision. Restore prior affected records, review flags and any auto-created category together. A linked existing expense loses just the new link on undo. A newly recorded payment is removed and the occurrence reopens. Reject a stale inverse when another edit intervenes. Preserve the current 12-second toast with its pause while dialogs are open. Never post an old ledger snapshot for undo.

### Financial acceptance rules

- Store integer paise. Validate positive entry amounts, signed opening cash and safe aggregate ranges. Keep IST ledger dates as YYYY-MM-DD and times as HH:mm. Use UTC instants for security, expiry and audit. Reject future personal entries, allow future schedules. A backdated entry can extend the tracking start. Any entry write clears checks for both original and destination days.
- Cash equals opening plus salary, income and borrowing less expenses, investment transfers and repayments. Outstanding debt equals borrowing less repayments across all history. Budget left deducts expenses alone. Everyday spending excludes the fixed portion. Preserve category and priority separately. Updating a category default never rewrites past rows.
- Salary rates are plans. Only a receipt increases cash. Enforce one actual receipt per IST month and exclude the month already included in opening cash. Prevent a subsequent opening edit that conflicts. Keep earlier rates when a later rate takes effect.
- A repayment references an owned borrowing. Enforce lender name, due date, chronology including same-day times and remaining principal, even on edits. Refuse to remove or reduce a borrowing below existing repayments. Loan balances and investment totals derive from entries.
- Reserve the larger of unspent fixed reserve and priced outstanding bills through month-end, including overdue items. Count unknown amounts separately. Divide available budget over days remaining in the calendar month. Start tomorrow after review or at 21:00 IST, except on the last day. Floor to whole rupees, clamp daily allowance to zero and distinguish an unset limit. Payday is a label and a separate forecast boundary.
- Keep the original calendar anchor through short months and leap years. Interval null means irregular refill, zero means one occurrence and positive integers count months. Respect lead days, end dates and amount overrides. Derive occurrences, including missed dates, with bounded expansion. Only actual payments affect money. No background process creates expenses.
- Identify scheduled payments by series ID and original date regardless of rescheduling. A revision shares the group and gets a new series ID. Preserve historical paid and unresolved original dates while preventing a successor from charging them again. A refill receives a unique event ID. Linking keeps the expense ID, date and amount. Editing retains bill identity. Deleting the linked payment reopens only the corresponding scheduled occurrence.
- Preserve Monday-based weeks, elapsed-month comparisons, calendar years, equal-length custom comparisons and date clamping. Distinguish unreviewed, reviewed zero and future days. Reconcile each graph to its source entries. Do not sum cached balances or treat a scheduled amount as a paid expense.

## 6. Axios integration and data migration

**Why an adapter is necessary.** `Ledger.save(next, message, undoable)` is currently synchronous. Forms use its boolean to close, clear fields, advance the bill stack and show success. An unresolved Promise is truthy. Replacing this function alone would show false success. Convert every personal mutation caller to await completion, including QuickAdd, Save + next, bill gestures, day checks, category edits, restore and Undo. Keep demo and preview on their current local controllers. Use named actions that carry intent, especially link versus create, skip versus pause and single versus future edits. Do not infer these distinctions from a full-ledger diff.

**Integration seam after approval**

1. Create a single web Axios instance at the data boundary with configurable base URL, cookie credentials, CSRF, request cancellation and error mapping. No global interceptors that affect demo or preview. Never retry non-idempotent writes with a fresh key. On 401 clear protected state, cancel outstanding work and reauthenticate once. Do not replay financial actions against a different account. [Axios interceptors](https://axios-http.com/docs/interceptors)
2. Resolve session and workspace before rendering personal information. Keep hash navigation and check direct loads, browser history and dialogs. Only show People for active admins in the connected workspace. Keep mock profiles scoped to sample mode. No ledger requests on demo or preview interactions. Never transmit assistant prompts.
3. Hydrate `{version,start,opening,included,rows,cats,rates,plans,bills,reviewed,reminder,enabled}` from one consistent snapshot, reconstructing bill changes and review maps. Keep server revision separate from file version. Adapt command responses to the same shape. The current selectors require full history for cash carry, search, category ranking and loans. Initially hydrate complete history in memory with bounded pages pinned to one revision. If it changes, restart. Never mark a partial page as a complete ledger. Measure before introducing windowed reads. Server summaries provide cross-checks and a mobile contract.
4. Cancel stale reads on sign-out, workspace or date changes. Scope caches by user and generation, clear sensitive memory on exit and use no-store responses. Prevent races on double taps. Keep drafts on ordinary save failures and never animate or clear a form before commit. Theme, privacy and gesture interactions remain instant. Use the existing error and toast surfaces.
5. Build the API against real Express and a disposable MongoDB replica set before enabling the Axios adapter. Keep a reversible configuration switch. A failed online connection must never silently write local personal data or present an empty ledger as current.

**Migration and restore**

- The old `moneymanager:salary:1:personal` key has no verified account identity. Never silently bind it to the first login, upload it on launch or migrate the sample `accounts` object. Offer a deliberate, owner-confirmed transition using the existing backup flow. Preserve the original local copy until the user separately elects to remove it. After online enrollment do not render that legacy copy as a fallback after logout.
- Accept raw older ledgers and the current `{app,saved,ledger}` envelope. Migrate missing bills to an empty array. Validate the entire graph, amounts, dates, links, normalized category collisions, review keys, version and size. When legacy records need correction, return precise errors without overwriting either copy. No account roles, credentials or preview state in backups.
- Dry-run under a new invisible generation. Return owner-bound validation ID, expiry, record counts, date span, reconciliation totals and expected revision. Require explicit confirmation before replacement. On commit recheck identity and revision, then atomically activate the validated generation with its opening and reminder state. Preserve the previous generation for guarded undo and controlled cleanup. Expired import cleanup must never delete an active generation.
- Verify export → import → export equivalence by normalized data and financial totals. Retain both local and server data if conflicts exist. Do not auto-merge. Rollback after server writes must preserve those writes and provide a current export.

## 7. Implementation order and acceptance gates

| Stage | Future work | Gate before moving on |
|---|---|---|
| 0. Baseline | Recheck Git, incoming web changes, secret remediation, disposable DB, agree on account flows. Write OpenAPI and fixture contracts under Backend. | No tracked credentials in new changes, no real data, fixture totals reproducible |
| 1. Foundation | Existing Express entry points, config, DB, indexes, validated DTOs, errors, health, request tracing and tests | Start, readiness, shutdown, bad configuration and DB outage tests pass |
| 2. Identity | First admin, enrollment, sessions, recovery, profile and People | Guest, disabled, expired, revoked, member, admin and direct-ID isolation checks pass |
| 3. Ledger | Setup, import validation, categories, entries, salary, plans, loans, investments, reviews, operation protocol and undo | Rules match web fixtures. Replay, cross-owner references and competing writes covered |
| 4. Bills | Schedules, single overrides, successors, pause, resume, stop, payments, links and refills | Missed, early, leap-year, duplicate, reschedule, stale link, delete and undo tests pass |
| 5. Read models | Home allowance, search, reports, settings, backup export and reversible import commit | Exact amounts reconcile to rows and prior periods. Full backup round-trip passes. |
| 6. Connectivity | Axios transport tests, then approved web wiring only, linked to isolated API | UI keeps its layout. Failed saves retain drafts. Refresh and second-client edits are consistent. |
| 7. Release review | Run regression matrix, compare screens and report remaining issues | No data changes outside isolated fixtures. No deployment or mobile edits. |

### Test matrix for the connected build

- Run the existing frontend lint, unit, build and browser scripts against the current baseline. Preserve the tests for local demo and preview. Add a separate connected suite. Use isolated Chrome profiles and a uniquely named DB. No production credentials or real customer records.
- Test both account roles and two unrelated users. Include unauthorized direct page loads, ID substitution in every relationship, restricted field updates, simultaneous last-admin changes, expired invitations, session revocation, access Undo and owner-only exports.
- Repeat data writes through two Axios clients with stale revisions, delayed or dropped responses, double submission, server restart and a forced transaction abort between linked writes. Check one receipt, one payment, no orphan category, no excessive repayment, no duplicate salary and no unrelated rollback.
- Compare a fixed 27 Dec 2026 IST fixture against the web domain functions. ₹50,000 salary, ₹3,000 borrowed, ₹2,000 repaid, ₹10,000 invested and ₹21,000 expenses produce ₹20,000 cash, ₹1,000 owed and ₹4,000 left of ₹25,000. ₹8,000 fixed gives ₹13,000 everyday. After ₹799 Wi-Fi is reserved, ₹3,201 is free. Verify ₹640/day across five days and **₹800/day** across four at the demo's 21:30 clock. Electricity estimated at ₹1,200 and paid at ₹1,346 changes spending by ₹1,346 once. Include no budget, zero budget, negative cash, end-of-month, overdue and missing reviews.
- Drive login → setup/import → quick and detailed entry → edit → Save + next → review → salary → borrow/repay → investment → bill creation/payment/link → Undo → report drill-down → backup → sign out. Verify direct API state, UI totals on refresh, independent second session and the absence of private data after logout. Compare light and dark at phone and desktop widths. Confirm zero sample financial writes to the API.
- Record which checks ran, failures, performance of long ledgers, remaining untested mobile behavior and the exact local URLs. No live connectivity has been tested at planning time because the server entry points are empty.

**Decisions for implementation approval.** Confirm invitation-only onboarding, a verified recovery channel for existing accounts, the separate replica set, and the narrow web connectivity changes. The backend contract can be developed and tested independently while web and mobile presentation stay frozen.

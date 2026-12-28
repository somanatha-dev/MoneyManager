# MoneyManager backend

One Express server and one MongoDB database for the website in `../Frontend` and the phone app in `../Frontend-Mobile`. It uses the website's own money maths from `../Frontend/src/domain`, so all three always agree.

## Run it

You need Node 22.17 or newer. On a fresh checkout run `npm ci` in each folder once.

1. Copy `.env.example` to `.env` and fill in `MONGODB_URI`. Without it, the server starts a private MongoDB on this computer instead.
2. In `Backend`, run `npx nodemon server.js`, or `node server.js` for a single run. The first start creates the collections, their rules and their indexes.
3. In `Frontend`, run `npm run dev` and open [MoneyManager](http://127.0.0.1:5173/). The website always uses port 5173, so nothing else may be running there.
4. For the phone, see the [app's guide](../Frontend-Mobile/README.md).

**The first account.** Run `npm.cmd run admin` here. It prints a private link that works once, for 20 minutes. Open it on this computer and choose your own email and password. Everyone else is invited from **Profile → People**. Once an account exists the command refuses to make another link.

| Command | What it does |
| --- | --- |
| `npm.cmd run admin` | Makes the link for the first account. Add `-- --file` to get it as a file |
| `npm.cmd run localdb` | Starts the private MongoDB on this computer |
| `npm.cmd test` | Tests the API and the database, on temporary collections in the private MongoDB |
| `npm.cmd run e2e:dev` | Uses the connected website in Chrome, from invitation to sign-out |
| `npm.cmd run e2e` | The same on the built website. Run `npm run build` in Frontend first |
| `npm.cmd run contract` | Writes `openapi.json`, the list of all requests |

The browser tests need `PLAYWRIGHT_PATH` (where Playwright is) and `CHROME_PATH` (where Chrome is).

## Settings

All settings are in `Backend/.env`. Never commit that file, and never put its values in the website or the app.

| Setting | Purpose |
| --- | --- |
| `MONGODB_URI` | The database, with its name at the end of the address. It must be a replica set, as every Atlas cluster is |
| `PORT` | Where the server listens. The default is 4080 |
| `PUBLIC_APP_URL` | The address people open. Links in invitations start with it, and browsers may only write from it. Leave it empty while developing |
| `SMTP_URL`, `MAIL_FROM` | The mail server for checking addresses and forgotten passwords. Without both, these two answer that email is not set up |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/models` | One Mongoose schema for each collection. `fields.js` has the types they share |
| `src/db` | The connection, turning stored records into what the apps use and back, saving a change, cleaning up |
| `src/services` | `money.js` has every change to a ledger, `identity.js` accounts and links, `validation.js` what is accepted |
| `src/routes`, `src/controllers` | The addresses of the API, and the sign-in and invitation pages |
| `src/middlewares` | Who is asking, and whether they may |
| `src/pages` | Style and script of the sign-in pages |

## The database

| Collection | One document is | Found by (indexes, besides `_id`) |
| --- | --- | --- |
| `users` | A person who can sign in | Email, unique |
| `sessions` | One signed-in browser or phone. Only a hash of its key is stored | Person. Deleted by itself when it ends |
| `tokens` | One private link: set up, invite, recover, verify | Person and purpose, unique. Deleted by itself when it ends |
| `ledgers` | One person's settings, plans, salary and counters | Person, only one active. End date, for the clean-up |
| `entries` | One entry | Id. Last change. Moment. Loan, salary month and bill date, only for the few entries that have them |
| `categories` | One category | Id. Name, unique |
| `bills` | One bill schedule with its changed dates | Id |
| `reviews` | The checked days of one month, in a single number | Month |
| `removals` | What was deleted, so that other devices delete it too | Change. Deleted by itself after 90 days |
| `operations` | One save: proof that it was done, and how to undo it | Person and key, unique. Deleted by itself after 24 hours |
| `audit` | Who changed whose access | Deleted by itself after a year |
| `locks` | One document that keeps two changes of admins apart | |

- **Types.** Money is whole paise as a 64-bit integer, so sums never drift. Dates and moments are real dates. Links between collections are ObjectIds. MongoDB checks every document against the schema too, so nothing malformed gets in by another way.
- **Every index on a person's records starts with their ledger.** A question therefore only ever touches the records of one person, however many people there are. `npm test` checks that the main reads use an index and look at no more documents than they return.
- **A save writes only what changed.** The counters in `ledgers` change with it in one transaction. Its cost does not grow with the length of the history.
- **A restore is written beside the old ledger** and takes its place in one step, so a broken connection never leaves half of it. The old one is kept for 48 hours, for Undo, and then cleared away.

## How the apps stay the same

Amounts are whole paise and dates are India's. `openapi.json` lists every request. The base address is `/api/v1`.

1. An app asks `GET /bootstrap` once and keeps the whole ledger. The answer has a `mark`.
2. After that it asks `GET /bootstrap?since=<mark>` or `GET /ledger/changes?since=<mark>`. The answer holds only what changed since then, which is mostly nothing.
3. A save sends the last `revision` as `If-Match` and its own `Idempotency-Key`. The answer has what changed. If the answer gets lost, sending exactly the same again saves nothing twice.
4. If another device was first, the answer is `412`. The app catches up and sends the change again with the new revision.
5. `POST /operations/<key>/undo` takes back the latest save, for 24 hours.

Both apps apply the answers with `follow` from `Frontend/src/domain/sync.js` and word their requests with `Frontend/src/domain/commands.js`.

## Signing in

- **Website:** a cookie that scripts cannot read, plus a token against forged requests. It ends after 30 minutes without use, or after seven days.
- **Phone app:** a key in the phone's encrypted storage. It ends after 30 days without use, or after 180 days.
- Turning off access, a new password and a recovery end every session of that person at once.
- Inviting people, changing access and restoring a backup need a password that was typed in the last 15 minutes.
- An address may fail to sign in 25 times in 15 minutes. One account may ask 300 things in a minute.
- An admin never sees anyone's money, and never gets the link for a forgotten password. That only goes to the person's own checked address, so keep a second admin.

## Before it goes online

Set `NODE_ENV=production` and an `https` address in `PUBLIC_APP_URL`. Give the server a database user that can only read and write this one database, plus `collMod` for changes to the schemas. One server process handles about 100 saves a second. The database can take far more, so add processes first when that is not enough.

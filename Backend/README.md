# MoneyManager backend

One Express server and one MongoDB database for the website in `../Frontend` and the phone app in `../Frontend-Mobile`. It uses the website's own money maths from `../Frontend/src/domain`, so all three always agree.

## Run it

You need Node 22.17 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/). On a fresh checkout run `npm ci` in each folder once.

1. Copy `.env.example` to `.env`. Leave `MONGODB_URI` empty.
2. In `Backend`, run `npm.cmd run db`. It starts [a database and a pretend inbox](#on-this-computer) in Docker. They start again by themselves together with Docker Desktop.
3. Run `npm.cmd run dev`, which starts the server again after every change, or `npm.cmd start` for a single run. The first start creates the collections, their rules and their indexes.
4. In `Frontend`, run `npm run dev` and open [MoneyManager](http://127.0.0.1:5173/). The website always uses port 5173, so nothing else may be running there.
5. For the phone, see the [app's guide](../Frontend-Mobile/README.md).

**The first account is the super admin.** Run this here, with your own email, mobile number and name:

```powershell
npm.cmd run superadmin name@example.com 9876543210 "Your name"
```

It asks for a password, which does not show while you type. Then sign in. It opens the super admin page, and there is no money in this account, see [The border](#the-border). For your own money, create an account for yourself under **People** there, like for everybody else, with another email address. The same command gives you a new password if you are ever locked out. It works on the database of this computer. For the real server, see [Commands for the real server](../DEPLOY.md#commands-for-the-real-server).

| Command                     | What it does                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm.cmd run superadmin`    | Makes the super admin, or gives them a new password. See above                                                    |
| `npm.cmd run email`         | Sends one real email through Brevo and shows its answer. Only for setting it up, see [Emails](#emails)            |
| `npm.cmd run db`            | Starts the database and the pretend inbox in Docker. `db:stop` stops them and keeps what is in them               |
| `npm.cmd test`              | Tests the API, the database and the rules for [backups](../ops/README.md), on temporary collections in Docker     |
| `npm.cmd run e2e:dev`       | Uses the connected website in Chrome, from sign-in to sign-out                                                    |
| `npm.cmd run e2e`           | The same on the built website. Run `npm run build` in Frontend first                                              |
| `npm.cmd run e2e:assistant` | Uses the assistant in Chrome, with a stand-in for the AI                                                          |
| `npm.cmd run ai -- status`  | Whether AI is ready and how much it was used. `off` and `on` are its switch. See [the assistant](AI-ASSISTANT.md) |
| `npm.cmd run contract`      | Writes `openapi.json`: every request, what it may say and what comes back. See [Tests](#tests)                    |

The browser tests need `PLAYWRIGHT_PATH` (where Playwright is) and `CHROME_PATH` (where Chrome is).

## Settings

All settings are in `Backend/.env`. Never commit that file, and never put its values in the website or the app.

| Setting                            | Purpose                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MONGODB_URI`                      | Only on a host: the database, with its name at the end of the address. It must be a replica set, as every Atlas cluster is. Leave it empty here                          |
| `TEST_MONGODB_URI`                 | Only if the tests should use another database than the one in Docker. It has to be on this computer and be called `money_test`                                           |
| `PORT`                             | Where the server listens. The default is 4080                                                                                                                            |
| `PUBLIC_APP_URL`                   | The address people open. Links in emails start with it, and browsers may only write from it. Leave it empty while developing                                             |
| `OLD_APP_URL` | Only on a host, after the website moved. Its pages lead to the new address, and a page that is still open there may save. [An address of your own](../DEPLOY.md#an-address-of-your-own) |
| `APP_LATEST`, `APP_MINIMUM_BUILD`, `APP_URL`, `APP_NOTES` | Only on a host: the newest phone app, the oldest build that may still be used, where people get it, and what is new. [A new version of the app](../DEPLOY.md#a-new-version-of-the-app) |
| `NODE_ENV`, `TRUST_PROXY`, `HOST`  | Only on a host. `production`, how many proxies stand in front (one if empty), and where to listen (everywhere if empty). [Putting it online](../DEPLOY.md) explains them |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `MAIL_FROM` | Emails on a host: `brevo`, its key, and who they come from. See [Emails](#emails) |
| `SMTP_URL`                         | Emails here: the pretend inbox in Docker. Also for a host that lets a mail server through |
| `SMS_PROVIDER`, `FAST2SMS_API_KEY` | Codes by text message, only used when no email can be sent. See [Forgotten passwords](#forgotten-passwords) |
| `GROQ_API_KEY`, `AI_…`             | AI for the assistant, on Groq's Free plan only. Without them it works from the entries alone. [The assistant](AI-ASSISTANT.md) lists them all                            |

## Where things are

| Folder                          | Contents                                                                                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/models`                    | One Mongoose schema for each collection. `fields.js` has the types they share                                                                                                                                                  |
| `src/db`                        | The connection, turning stored records into what the apps use and back, saving a change, cleaning up                                                                                                                           |
| `src/services`                  | `money.js` has every change to a ledger, `identity.js` accounts and passwords, `people.js` what the super admin does with other accounts, `rules.js` switches and limits, `allowed.js` whether somebody may use something now, `stopped.js` what a suspended person can still do, `moving.js` a new email address that waits for its owner, `devices.js` where somebody is signed in, `recovery.js` codes for forgotten passwords, `signin.js` codes on a new device and those on paper, `reports.js` what broke and for whom, `watch.js` the email about it, `counting.js` how the app is used and `overview.js` the totals of it, `running.js` what the server can do right now, `space.js` how full the database is, `email.js` and `messages.js` everything that is sent to people, `validation.js` what is accepted |
| `src/assistant`                 | Understanding a question, working out the answer, chats, and what may be sent to the AI                                                                                                                                        |
| `src/export` | A report of somebody's money as Excel or PDF: the figures, the words, both files, their fonts, and the weekly limit |
| `src/ai`                        | The only connection to Groq, its limits and its switch                                                                                                                                                                         |
| `src/routes`, `src/controllers` | The addresses of the API, and the sign-in pages. `answers.js` and `contract.js` say exactly what each request accepts and answers                                                                                              |
| `src/middlewares`               | Who is asking, whether they may, and how often. Every error becomes an answer here                                                                                                                                             |
| `src/pages`                     | Style and script of the sign-in pages                                                                                                                                                                                          |
| `tests/browser`                 | The checks that use the website in Chrome. The other tests are next to what they test, as `*.test.js`                                                                                                                          |

## The database

| Collection      | One document is                                                                               | Found by (indexes, besides `_id`)                                                                           |
| --------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `users`         | A person who can sign in                                                                      | Email, unique. The one super admin. Deleted accounts                                                        |
| `sessions`      | One signed-in browser or phone. Only a hash of its key is stored                              | Person. Deleted by itself when it ends                                                                      |
| `devices` | One phone or browser somebody signed in with: its model or "Chrome on Windows", and a hash of its key. Never an internet address or a place | Person and key. Deleted by itself after 200 days without signing in |
| `tokens` | One proof that works once: a right code, a right password that still needs one, or a link to check an address. The one of a suspended person works for half an hour. Only a hash is stored | Person and purpose, unique. Deleted by itself when it ends |
| `codes`         | The last code someone was sent, scrambled, and how often they asked and guessed               | Person. Deleted by itself after a day                                                                       |
| `signincodes` | The same for signing in on a new device, so that both can be on their way at once | Person. Deleted by itself after a day |
| `recoverycodes` | One of the ten codes on paper of the super admin, as a hash. Deleted when it is used | Person |
| `ledgers`       | One person's settings, plans, salary and counters                                             | Person, only one active. End date, for the clean-up                                                         |
| `entries`       | One entry                                                                                     | Id. Last change. Moment. Lenders, loan, salary month and bill date, only for the few entries that have them |
| `categories`    | One category                                                                                  | Id. Name, unique                                                                                            |
| `bills`         | One bill schedule with its changed dates                                                      | Id                                                                                                          |
| `reviews`       | The checked days of one month, in a single number                                             | Month                                                                                                       |
| `goals`         | One savings goal                                                                              | Id                                                                                                          |
| `hints`         | The category someone asked to remember for a description                                      | Id. Description, unique                                                                                     |
| `removals`      | What was deleted, so that other devices delete it too                                         | Change. Deleted by itself after 90 days                                                                     |
| `operations`    | One save: proof that it was done, and how to undo it                                          | Person and key, unique. Deleted by itself after 24 hours                                                    |
| `conversations` | One chat with the assistant: its title and subject, never entries or totals                   | Person and last change                                                                                      |
| `turns`         | One question and its answer                                                                   | Person and key, unique. Chat and moment. Ledger. Deleted by itself after a day when chats are not saved     |
| `proposals`     | One change the assistant prepared. It can be saved once                                       | Chat. Deleted by itself after a day when it has no chat                                                     |
| `dismissals`    | One observation somebody does not want to see again                                           | Person and key, unique                                                                                      |
| `aibudget`      | One document that counts what AI used. Numbers only                                           |                                                                                                             |
| `emailbudget` | One document with the moments when emails were sent in the last 24 hours, never to whom. Two small ones with the last notice to the super admin | |
| `audit`         | What the super admin did with whose account, or for everyone                                                   | Person and moment. Deleted by itself after a year                                                           |
| `reports` | One mistake in one person's app or in the server, however often it happened. Known words, names of files and what the person wrote, never an amount | Person and mistake, unique. Deleted by itself 90 days after the last time |
| `exports` | For which times one person had a report made in the last days, to count them. Never the file | Person |
| `rules` | What is switched off or limited: one document for everyone, and one for each person who has something of their own | |
| `usage` | How often one person, or everybody together, used something with a limit on one day. Numbers only, never what for | Person. Deleted by itself after 35 days |
| `counts` | The totals of one day: how many people used the app, what broke, how fast the server was. Nobody's name | Day. Deleted by itself after 13 months |
| `locks`         | One document that keeps two changes of accounts apart                                         |                                                                                                             |

- **Types.** Money is whole paise as a 64-bit integer, so sums never drift. Dates and moments are real dates. Links between collections are ObjectIds. MongoDB checks every document against the schema too, so nothing malformed gets in by another way.
- **Every index on a person's records starts with their ledger.** A question therefore only ever touches the records of one person, however many people there are. `npm test` checks that the main reads use an index and look at no more documents than they return.
- **A save writes only what changed.** The counters in `ledgers` change with it in one transaction. Its cost does not grow with the length of the history.
- **A restore is written beside the old ledger** and takes its place in one step, so a broken connection never leaves half of it. The old one is kept for Undo, for 48 hours or until the next restore, and then cleared away.

### On this computer

`npm.cmd run db` starts two things from [docker-compose.yml](../docker-compose.yml). Only this computer can reach them.

| What | Where | What for |
| --- | --- | --- |
| MongoDB 8.0 | `127.0.0.1:27180` | `money_dev` for trying things out, `money_test` for the tests |
| [Mailpit](https://mailpit.axllent.org) | [127.0.0.1:8025](http://127.0.0.1:8025/) | Shows every email of the local server. None of them leaves this computer |

- **Real records cannot be reached from here.** Unless `NODE_ENV` is `production`, the server and its commands refuse every database that is not on this computer. The rule is in `src/db/address.js`. The tests accept nothing but `money_test`.
- For the emails, set `SMTP_URL` and `MAIL_FROM` as in `.env.example`, and leave `EMAIL_PROVIDER` and `SMS_PROVIDER` empty.
- What you try out stays when Docker or the computer is switched off. To start over with an empty database, run `docker compose down --volumes` in the main folder.

## How the apps stay the same

Amounts are whole paise and dates are India's. `openapi.json` lists every request with everything it accepts and answers. The base address is `/api/v1`.

1. An app asks `GET /bootstrap` once and keeps the whole ledger. The answer has a `mark`.
2. After that it asks `GET /bootstrap?since=<mark>` or `GET /ledger/changes?since=<mark>`. The answer holds only what changed since then, which is mostly nothing.
3. A save sends the last `revision` as `If-Match` and its own `Idempotency-Key`. The answer has what changed. If the answer gets lost, sending exactly the same again saves nothing twice.
4. If another device was first, the answer is `412`. The app catches up and sends the change again with the new revision.
5. `POST /operations/<key>/undo` takes back the latest save, for 24 hours.

Both apps apply the answers with `follow` from `Frontend/src/domain/sync.js` and word their requests with `Frontend/src/domain/commands.js`.

## Signing in

- **Website:** a cookie that scripts cannot read, plus a token against forged requests. It ends after 30 minutes without use, or after seven days. A second cookie, `mm_device`, only tells the server which browser it is, so that **Your devices** lists it once. It opens nothing, and it changes with each sign-in.
- **Phone app:** a key in the phone's encrypted storage. It ends after 30 days without use, or after 180 days.
- Turning off access, deleting an account and every new password end every session of that person at once.
- Signing in is the only way in. There is no sign-up, and no link that opens an account.
- Everything the super admin does with other people, changing your own mobile number and restoring a backup need a password that was typed in the last 15 minutes.
- An address may fail to sign in 25 times in 15 minutes, and one account 50 times in an hour. Once someone is signed in, only their own requests count for them: 300 in a minute, and 25 changes of a password in 15 minutes.

### Who may do what

There are two kinds of accounts, and nobody has both in one.

|  | The super admin | Everybody else |
| --- | --- | --- |
| How many | One, made with the command above | As many as the super admin creates |
| What opens | The super admin page: Overview, People, Controls, Health and You | The app with their money |
| Money | None, and never any | Their own, and nobody else's |
| Creates, deletes, restores and erases accounts | Yes | – |
| Suspends and locks accounts, signs out everywhere, changes name and mobile number of others | Yes | – |
| Switches AI and reports on and off, and says how many there are, for everyone or for one person | Yes | – |
| Gives a password, while nobody has used the account yet | Yes | – |
| Enters a new email for someone, who then says yes or no | Yes | – |
| Sees error reports, what the server can do, and totals of how the app is used | Yes | – |
| Deletes their own account | After handing the role over | Yes |

- The rules are in `Frontend/src/domain/people.js`. The server checks every request with them, and both apps use the same file to show only what is allowed.
- Nobody can change or delete the super admin in the apps. Only the command above can make one, and the database itself refuses a second one. Whoever was super admin before gets an ordinary account, with everything that is in it.
- **Everybody can have several accounts,** each with an email address and a password of its own. The super admin creates them, and the apps hold up to five side by side, see [Several accounts](#several-accounts).

### Switches and limits

What people can use, and how often. `Frontend/src/domain/rules.js` has the list, what each means and every word about it, for the server and both apps.

| | For each account | For everybody together |
| --- | --- | --- |
| AI answers: open questions in the chat | 5 a day | 100 a day |
| AI suggestions: categories, icons, insights, explanations | 20 a day | 100 a day |
| Reports as files | 2 a week | – |

- **On the super admin page,** **Controls** is for everyone, and **People → a person → Limits and switches** for one. Any "off" wins, and lasts until a day or until it is switched on. For a number, the person's own counts first. Nothing of this is ever copied from everyone to a person, so a change for everyone leaves those with something of their own alone.
- **`GET` and `PATCH /admin/rules`** or `/admin/people/:id/rules` take one change at a time and the revision in `If-Match`. They need no password, because one more tap puts everything back.
- **`src/services/allowed.js` is the only one that reads the rules.** It takes one of a number before the work begins, in a single step in the database, so many at once never get more. What brought nothing is given back. What nobody pays for is never counted: questions that the app answers by itself, and an icon that was asked for before.
- **The person is told,** and never that something is broken: how many AI answers are left, what is switched off and until when. `GET /assistant` and `GET /exports` say so.
- **Saving an entry and the backup are never in this list.** The apps would lose what the server refuses, and records belong to their owner.
- The super admin sees how often somebody used AI and reports, and never what for. `usage` has numbers only.

### What is counted

**Overview** on the super admin page shows how many people use the app, which parts of it, and how much of the free services is left (`GET /admin/overview`, `src/services/overview.js`). `Frontend/src/domain/overview.js` has the words, and `Frontend/src/domain/counted.js` the list of parts.

- **No app sends anything for it.** `src/services/counting.js` looks at the requests that come anyway, adds up in memory and writes every five minutes, so nobody waits for it. If the server stops without a warning, those five minutes are missing.
- **Of everybody** it keeps the last day on which they used the app (`seen` in `users`). The super admin sees it under **People → the person**, to know which accounts are still used.
- **Of those who said yes,** also the last day for each part, such as bills or goals (`used` in `users`). Never what for, how often or at what time. Everybody is asked once on Home, and **Your privacy → Count what I use** changes the answer. A no deletes what was kept, at once. Without an answer nothing of this is kept.
- **The super admin never sees who used which part,** and no number of people below five: it says "Under 5". While fewer than five have said yes it says nothing at all about the parts, because even "nobody" would tell on them.
- **Everything else is a total of one day** in `counts`, without names: people, wrong passwords, requests that failed or came too fast, answers by how long they took, and how often an account reached its limit.
- **Needs a look** stands above it when there is something to do: a suspended person asks for a review, emails cannot be sent, the database fills up, new error reports came, AI was used up three days in a row, or 50 wrong passwords in one day.
- `src/services/counting.test.js` checks all of this, also that the answer names nobody.

### Suspended and locked

Two ways to keep somebody out for a while (`stopped` in `users`, `PUT /admin/people/:id/stopped`, `Frontend/src/domain/stopped.js`). Both sign out every device at once, and nothing in the account is lost.

| | Suspended | Locked |
| --- | --- | --- |
| For | Broken rules | A stolen phone, or a password that somebody else knows |
| Ends | On a day, or when the super admin lifts it | With a code by email and a new password, or when the super admin unlocks it |
| The right password | Answers `403` with `SUSPENDED`, why, until when, and a ticket | Answers `403` with `LOCKED`, before any code goes out |
| What is still possible | Saving all records, asking once for a review, deleting the account: `POST /auth/stopped/backup`, `/review` and `/leave` with the ticket | Nothing, because it could be the thief |

- **The ticket** works for half an hour and opens nothing else. Nobody is signed in with it. Whoever needs a code to sign in types one before they get it.
- **A new password does not end a suspension,** and only an address that its owner has confirmed gets a code. The super admin page says so before somebody is locked.
- **An app from before this** shows the same words where a wrong password would be shown. Its switch "can sign in" still works: off is a suspension without an end.
- While somebody is kept out, a new email address waits, see [Only the owner](#only-the-owner).

### Several accounts

- **On a phone** each account has its own key, its own copy of the ledger, its own list of what waits and its own app lock. `X-Account` says whom a request is for, and the key has to belong to it. Each account also has its own key of the device, so the server does not see that they are on the same phone.
- **In a browser** each account has its own cookies: `mm_sid_` and `mm_device_` with the id of the account. `X-Account` says which one counts. Without it there has to be exactly one. The cookie from before, `mm_sid`, counts until it ends.
- Signing out ends one account and leaves the others alone.

### The border

Every request of the API is for one side, or for everybody: signing in, one's own details and sending an error report. `src/middlewares/access.js` has both rules.

- **`control`** stands before everything under `/admin`. Whoever is not the super admin gets `403` with `ADMIN_ONLY`.
- **`money`** stands in `src/controllers/ledger.js`, and everything that comes after it is about money, also exports and the assistant. The super admin gets `403` with `CONTROL`, so there can never be a ledger in that account.
- `GET /bootstrap` answers both, because every app starts with it. For the super admin its `ledger` is `null`, and the apps open the super admin page.
- **A super admin from before version 3** has a ledger in the same account. Everything goes on for them as before, and **Profile** offers an account of its own for the money (`POST /me/apart`, `giveMoneyAnAccount` in `src/services/identity.js`): the account with the ledger gets the new address and password, and the super admin gets a new, empty one with the address, password and recovery codes from before. So no entry moves. The command never makes a super admin of an account with money in it.
- `src/services/border.test.js` tries every request of the list from both sides. One that is added later is tried as well.

- **A password from the super admin is temporary.** It opens nothing but the page where the person chooses their own. It is shown once, and only a hash of it is stored. It can only be given while nobody has used the account (`invited`), see [Only the owner](#only-the-owner).
- **A deleted account is closed at once** and can be restored for 30 days. Then the clean-up of the server erases it with everything in it. The super admin can also erase it earlier.
- **Everybody can delete their own account** under **Profile → Delete my account** (`DELETE /me`, `src/services/leaving.js`). It takes the password, and for those who need a code to sign in also a code. Every device is signed out, an email says until when it can come back, and the history has it. From there on it is the same as above.
- **What erasing removes** is in `eraseAccount` in `src/db/cleaner.js`. A test goes through all collections, so whoever adds one with something personal in it is told by its name. Only the list of who changed whose access stays for its year, with an id instead of a name.

### Only the owner

Whoever knows somebody's password, or reads the inbox that codes go to, can see everything in that account. So nobody else decides about either of them once it is in use, not even the super admin.

- **Password:** after the first sign-in only its owner can choose one, with the old one or with a code. `PUT /admin/people/:id/password` then answers `409` with `IN_USE`.
- **Email:** a new address from the super admin waits (`moving` in `users`, `src/services/moving.js`). Every device that is signed in asks the owner, who says yes or no (`PUT /me/address`). The old inbox gets an email, if it was confirmed. A new password with a code from the old inbox stops it.
- **Without an answer** it counts after seven days in which nobody used the account. Every use starts the seven days again, with every version of the app. So does lifting a suspension, signing somebody out and restoring an account, so nobody can be kept out until the time is over. This is for people who have lost their phone, their inbox and their password.
- **The same address** can be entered as well, for somebody who never confirmed theirs. Afterwards codes go there.
- **On a server that sends text messages,** only the owner changes the mobile number, because codes go to it.
- **Everybody can look it up:** **Your privacy → What was done with your account** (`GET /me/history`) lists what somebody else did with it, for a year.
- `src/services/moving.test.js` tries every request about a person, alone, in pairs and in long rows, and then tries to get in. A new request has to be added there, or the test fails.
- **What this cannot prevent:** the super admin could wait until somebody has not used the app for seven days, and nobody read the email. Whoever makes an account could also use it first and pass on a password of their own: the app then does not ask for a new one at the first sign-in, and that is the sign. And whoever has the database and the settings of the server needs no password at all.

### Codes at sign-in

With `LOGIN_CODES` a right password alone opens nothing on a new device. [DEPLOY.md](../DEPLOY.md#codes-at-sign-in) says how to switch it on, step by step.

1. `POST /auth/sessions` answers `202` with a `ticket` instead of `201`, and a code goes to the email address. The ticket works for ten minutes, for one person and once.
2. `POST /auth/sessions/code` takes the ticket and the code, and signs in. `/auth/sessions/code/again` sends a new one.

- **A device that has entered a code is known.** A browser for 30 days, if somebody left "Remember this browser" ticked. A phone until it signs out. The key from **Your devices** proves which one it is, see `trustedUntil` in `devices`.
- **That ends** with a new password on another device, a new address, "sign out everywhere", when the account is suspended or locked, and when somebody signs that device out or forgets it under **Your devices**.
- **A code** works for ten minutes and five guesses. There is one a minute and ten a day. A right one also confirms the address.
- **When no email can be sent,** the page says so and still takes a code from paper. The super admin makes ten under **You → Recovery codes**, and `npm.cmd run superadmin` prints new ones.
- **Confirming a password** before something important is `POST /auth/confirm`. It is no new sign-in and needs no code.
- **Version 1 of the phone app** has no place for a code. Whoever needs one gets `UPDATE_APP` when signing in with it. Phones that are signed in carry on.
- **A mistake in the setting** means "off", never that nobody gets in. The log of the server says so at the start.

### Reports as files

**Profile → Export** makes a report of any time, as PDF to print or as Excel to go on working with.

1. `src/export/report.js` takes every figure from the ledger, with the same maths as the page **Reports**. Both files only draw what is in there, so they always say the same.
2. `words.js` lets AI write what stands out, from totals only and with every sentence checked, as for insights. Without AI, or when it is busy, fixed rules write instead. Only words by AI are marked as such.
3. `excel.js` or `pdf.js` makes the file, in memory. It goes out in the answer as base64 and is kept nowhere.

- **Two a week** for each person, Monday to Sunday in India. The super admin can change that number, see [Switches and limits](#switches-and-limits). The same time again within a day is free, also as the other kind of file. Room is taken before the work begins and given back if no file comes of it.
- **One at a time,** because a free server has little memory. 20,000 entries take about a second and at most 75 MB. More than five in line are asked to wait.
- **It needs a password** that was typed in the last 15 minutes, like restoring a backup.
- **Texts stay texts.** A note such as `=HYPERLINK(…)` never becomes a formula in Excel.
- **Indian scripts:** the PDF has a font for each of nine scripts, all under the Open Font License, see `fonts/OFL.txt`. Reading and printing are right. Text that is copied *out* of a PDF can have its letters in the wrong order, which is how PDF works. Letters of other scripts are left out, and the report says so. The Excel file has everything.
- A financial year or a year is compared with the same months of the year before, everything else with as many months or days right before it.

### Error reports

When an app or the server makes a mistake, the super admin finds it on the super admin page, under **Health**. [DEPLOY.md](../DEPLOY.md#error-reports) says how to read one.

- **Nothing private can get in.** An error can repeat what somebody typed, such as "Choose the first due date for Rent". So its words are not cleaned, they are compared with a list of what JavaScript, React and Expo say about a mistake. Only what is on the list is sent. The list is in `Frontend/src/domain/report.js`. The app uses it before it sends a report, and the server uses it once more.
- **What somebody writes about a crash** is kept, without numbers, addresses and links.
- The same mistake of the same person is counted and not repeated. A solved one that comes back is new again.
- A person can send 10 in an hour, and no more than 100 are kept for each. Everyone can switch them off under **Profile → Send error reports**. The server's own mistakes are then kept without a name.
- Every ten minutes the server looks whether something is new, and writes the super admin at most one email a day about it. It says how many there are and nothing else. Their address has to be confirmed.
- The words of the page **Your privacy** are in `Frontend/src/domain/privacy.js`. Whoever changes what is kept or sent changes them too.

### Forgotten passwords

"Forgot your password?" sends a code with six digits to the email address in the account. It works for 10 minutes and allows five guesses. A person gets at most one code a minute and five a day. The answer is the same whether or not the account exists.

- **Only confirmed addresses get a code.** The super admin may have mistyped the address, and then a stranger would get into the account. Everyone confirms their own under **Profile → Confirm your email**: it sends a link that works for 20 minutes. Whoever forgets the password before that asks the super admin, see [Only the owner](#only-the-owner).
- Confirming the address that is there already signs nobody out. A new address does, everywhere.
- Without a way to send emails, the code goes to the mobile number as a text message:

| `SMS_PROVIDER`         | What happens                                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fast2sms`             | A text message through [Fast2SMS](https://docs.fast2sms.com/reference/quick-sms.md), with your own `FAST2SMS_API_KEY`. It costs money for each message, paid in advance |
| `window`               | The code appears in the window of the server. Only for trying it out, and refused in production                                                                         |
| empty, or not finished | The page says that codes are not set up. Nobody can get back in then, so a real server needs a way to send emails                                                       |

### Emails

`src/services/email.js` is the only place that sends them, and `messages.js` has their words.

| `EMAIL_PROVIDER` | Where they go |
| --- | --- |
| `brevo` | To real people, through [Brevo](https://developers.brevo.com/reference/sendtransacemail) over https with `EMAIL_API_KEY`. Only on a host: anywhere else the server refuses it. [How to set it up](../DEPLOY.md#emails) |
| `smtp`, or empty with an `SMTP_URL` | To that mail server. Here it is the pretend inbox in Docker |
| empty | Nowhere |

- **Plain text on purpose.** To anything prettier, Brevo adds a hidden picture that reports who has opened it, and leads links through an address of its own.
- **At most 250 in 24 hours,** of the 300 that are free. 50 of them are kept for codes, so that nothing else can lock anybody out. The numbers are in `emailbudget`.
- **One more try** after a bad moment, and never after a refusal. Both tries have the same key, so nobody gets an email twice.
- What goes wrong is in the log of the server, without the key and without any address.
- **Once a day** the server asks Brevo whether it would still send, without sending anything. `/health/live` has the answer as `email`, and `node ops/live.js` reads it. That also keeps the key in use, because Brevo deletes one after 90 days without.

## Tests

`npm.cmd test` needs the database in Docker (`npm.cmd run db`). It makes collections of its own and deletes them afterwards. No real record is ever touched, and nothing is sent to Groq or anyone else.

| File                                            | What it makes sure of                                                                                                                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routes/contract.test.js`                       | `openapi.json` is what the server really does, and everything the apps send is accepted. **Every answer in every other test is checked against it too**                                                   |
| `services/moving.test.js` | Nobody but the owner gets into an account that is in use, whatever the super admin tries and in whatever order |
| `services/rules.test.js` | A switch or a limit counts where it should, of many requests at once only the right number gets through, and the person reads why |
| `services/stopped.test.js` | Nobody who is suspended or locked gets in, their records stay theirs, and the ticket opens nothing else |
| `services/border.test.js` | The super admin gets nothing about money, and nobody with money gets anything about others. Every request is tried from both sides |
| `services/security.test.js`                     | Every request is tried by nobody, by another website, by somebody without rights, with an ended session, with a password that somebody else chose and with the ids of somebody else. A request that is added later is tried as well |
| `services/negative.test.js`                     | Odd values in every field, header and address, damaged backups, and questions about impossible dates. Nothing may be called a mistake of the server                                                       |
| `services/usage.test.js`                        | Hundreds of changes in any order on two devices, repeated and taken back, and several at the same moment. `$env:SEED=5` and `$env:STEPS=500` try another order                                            |
| `db/address.test.js`                            | The server, its commands and the tests refuse every database that is not on this computer                                                                                                                 |
| `services/{api,account,people,storage}.test.js` | Each feature by itself, what the database keeps, and its indexes                                                                                                                                          |
| `assistant/*.test.js`, `ai/*.test.js`           | Answers, privacy and limits of the assistant, with a stand-in for Groq                                                                                                                                    |

If `contract.test.js` fails after a change, an answer or a request is not what it was. The phone app of someone who has not updated expects the old one, so add to answers and never remove or rename. `GET /app` tells phones about new versions, and each request says in `X-App` which one it comes from. **Only signing in may be refused because an app is too old, never a save:** version 1 throws away what the server refuses. When the change is meant, describe it in `src/routes/answers.js` and run `npm.cmd run contract`.

## Before it goes online

Set `NODE_ENV=production` and an `https` address in `PUBLIC_APP_URL`. Give the server a database user that can only read and write this one database, plus `collMod` for changes to the schemas. Run one copy of the server, because it counts attempts in its own memory. It handles about 100 saves a second.

**When something is wrong**, the log of the server has one line for it: the id that the app was told, the kind of error, and for a mistake in the code the place. It never has what someone typed. `/api/v1/health/ready` answers within three seconds, also when the database does not.

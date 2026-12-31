# MoneyManager v2: the plan

Written on 30 December 2026, when version 1 was finished (commit `3680a93`, Android app 1.0.0 build 2). This file is the source for building v2. It says what to build, why, in which order, how, and how to know that it is done.

**Whoever builds this, Claude or a person:** read parts 1 to 4 first. They hold the rules and traps that are easy to break. Then work through part 5 in order. Tick off part 9 as you go, and correct this file when reality turns out different.

## Contents

1. [The goal and what is in v2](#1-the-goal-and-what-is-in-v2)
2. [Decisions to make first](#2-decisions-to-make-first)
3. [How the app works today](#3-how-the-app-works-today)
4. [Rules and traps](#4-rules-and-traps)
5. [The order of work](#5-the-order-of-work)
6. [Each feature in detail](#6-each-feature-in-detail)
7. [What I would add](#7-what-i-would-add)
8. [Testing and release](#8-testing-and-release)
9. [Checklist](#9-checklist)
10. [Facts, limits and sources](#10-facts-limits-and-sources)

---

## 1. The goal and what is in v2

**Goal:** make MoneyManager hard to lose, hard to break into and easy to look after, without paying anything.

| No. | Feature | Your decision | Size |
| --- | --- | --- | --- |
| F1 | Automatic backups of the database | Free, on this computer with Docker Desktop | M |
| F2 | A separate database for development | Docker Desktop | S |
| F3 | "Forgot password" | Code by email only, free | M |
| F4 | Automatic tests and releases | GitHub Actions, done properly | M |
| F5 | App lock with fingerprint, face or PIN | Yes | M |
| F6 | List of own devices, sign out one | Yes | M |
| F7 | "Please update" for old apps | Necessary | S |
| F8 | Error reports to the super admin, with the person's name | New section "Reports" in Profile | L |
| F9 | A code by email at sign-in | Mandatory for everyone | L |
| F10 | Small fixes without a new APK | Yes | M |
| F11 | Keep the free server awake | External website asks every 10 minutes | S |
| F12a | Export to Excel or PDF, arranged with AI | At most two a week for each person | L |
| F12b | Delete my own account | Yes | M |

Sizes compare the features with each other: S is small, M is medium, L is large.

**Not in v2:** Google Play (v3, costs money), an iPhone app (v4, costs money every year), and codes by SMS (cost money).

---

## 2. Decisions to make first

**All decided on 30 December 2026.** D1 by its answer below, and D2 to D9 as their defaults say.

| | Question | Default, and why |
| --- | --- | --- |
| **D1** | ✅ **Decided on 30 December 2026:** `falconaut.in` belongs to the owner of this project. Its website is **another application that is live**. | Emails go out through Brevo from `no-reply@mail.falconaut.in`. The other application is not touched. See "The domain" in F3. |
| **D2** | "Mandatory for login": every single time, or on every new device? | **Every new device.** The website signs people out after 30 minutes without use, so a code each time would mean many emails a day. After a right code, that browser is trusted for 30 days, and a phone for as long as it stays signed in. Nobody gets in from an unknown device without a code, so it is still mandatory. |
| **D3** | What counts towards "two exports a week"? | **Reports in Excel or PDF count.** Saving the plain backup file under **Profile → Backup** stays unlimited, because people must always be able to get their own records. The week runs Monday to Sunday, in India's time. |
| **D4** | The GitHub repository is **public**: everybody can read the code and this plan. Keep it so? | **Public** for now: automation is free without limit, and branch rules work. Private is possible too, with a limit on free minutes (see part 10). Either way, no secret may ever be in it. |
| **D5** | Where do backups go besides this computer? | An **encrypted** copy in a cloud folder. If the computer breaks, the backup is still there, and nobody else can read it. OneDrive was planned, but on this laptop only its folder is left and not its program, so the setup asks for the folder. |
| **D6** | Where do people download the APK? | A link you send yourself, such as Google Drive. The address goes into one setting, see F7. |
| **D7** | Who sees error reports? | Only the super admin. |
| **D8** | Can people switch error reports off? | Yes, a switch, on by default, with one sentence that says what is sent. |
| **D9** | Should MoneyManager get an address of its own, `money.falconaut.in`? | **Yes, before the first v2 APK.** Phones then no longer depend on Render's address. See A8 in part 7. |

---

## 3. How the app works today

Read the folder guides for details: [Backend/README.md](Backend/README.md), [Frontend/README.md](Frontend/README.md), [Frontend-Mobile/README.md](Frontend-Mobile/README.md), [Backend/AI-ASSISTANT.md](Backend/AI-ASSISTANT.md) and [DEPLOY.md](DEPLOY.md). This is what matters for v2.

```
 Phone app (Expo, React Native)          Website (React, Vite)
   secure storage: session key             cookie: session key
   SQLite: copy of the ledger              nothing stored
            │                                     │
            └──────────── https ──────────────────┘
                            │
              One Express server on Render (free)
              serves the website and /api/v1
                            │
              MongoDB Atlas (free, 0.5 GB)
                            │
              Groq (free) only gets totals, never entries
```

| Part | Where | Worth knowing |
| --- | --- | --- |
| Sign-in | `Backend/src/routes/accounts.js`, `services/identity.js` | Argon2id passwords. `sessions` holds only a SHA-256 of each key |
| Who is asking | `Backend/src/middlewares/access.js` | `policies().authenticated` reads session, person and ledger in one trip |
| Limits | `Backend/src/middlewares/limits.js` | Counted in memory, so only one copy of the server may run |
| Codes | `Backend/src/services/recovery.js`, `models/Code.js` | Six digits, ten minutes, five guesses, five a day. Already works with `by: 'email'` |
| Messages | `Backend/src/services/messages.js`, `email.js` | Email through Brevo on a host and Mailpit here, SMS through Fast2SMS |
| Contract | `Backend/src/routes/answers.js`, `contract.js`, `openapi.json` | The exact shape of every answer. Tests check all of them |
| Money rules | `Frontend/src/domain/*.js` | Shared by server, website and phone |
| Phone copies | `Frontend-Mobile/src/domain/*.js` | Byte for byte the same as the website's. A test checks it |
| Who may do what | `Frontend/src/domain/people.js` | One super admin, admins, members |
| Profile page | `Frontend/src/features/profile/Profile.jsx`, `Frontend-Mobile/src/features/profile/Profile.tsx` | Cards: contact, People (admins only), Your setup, Signing in |
| Sheets | `Frontend/src/app/dialogs.jsx`, `Frontend-Mobile/src/shell/sheetList.tsx` + `state/sheets.ts` | Every dialog is registered there |
| Crashes | `Frontend/src/app/Trouble.jsx`, `Frontend-Mobile/src/shell/Crash.tsx` | Show a friendly page. Nobody is told yet |
| Server address | `Frontend-Mobile/src/lib/address.json`, `src/lib/server.ts` | A release knows only the real server. Local use never reaches Render |
| Tests at v1 | | Backend 154, website 56 + 142 in Chrome, phone 196 on each platform |

---

## 4. Rules and traps

### Rules that must stay true

1. **Free only.** Nothing may be able to cost money, not even by accident. No payment method on Render, Atlas, Brevo or Expo.
2. **No real records in tests.** Automated tests use throwaway collections in a local database. Never test writes against Atlas.
3. **No demo data in the app.** Every figure comes from the person's own records.
4. **Nobody sees other people's money.** Not admins, not the super admin, and not through reports, logs or emails either.
5. **AI gets totals only.** Never entries, notes, names of people or account numbers. Every figure is worked out by our own code. AI must never be faked: what rules wrote may not be called AI.
6. **Fast.** The app opens at once from its own copy. Saving never waits for the server.
7. **Shared files are changed in `Frontend` first,** then copied to `Frontend-Mobile`. Never run a formatter over the copies.
8. **Add to the API, never remove or rename.** People keep old apps for months.
9. **Code style:** Prettier without semicolons, single quotes, trailing commas `es5`, width 110 in `Backend`, 120 in both apps. Comments explain why, in plain words.
10. **Ask before** real AI requests, real SMS, deleting data and anything that costs money.

### Traps found while building v1

| Trap | What happens | What to do |
| --- | --- | --- |
| **v1 phones drop refused changes** | `isRefused` in `Frontend/src/domain/account.js` treats every 4xx except 401, 408 and 429 as "the server said no" and **throws the waiting change away** | Never answer a save with "please update" or any new 4xx. See F7 |
| **v1 phones cannot enter a sign-in code** | Their sign-in expects a key at once | Release the v2 app first, switch codes on later. See F9 |
| **Confirming a password signs in again** | `withPassword` → `account.signIn` makes a new session to prove who you are | With F9 this would ask for a code each time. F9 adds a request of its own for it |
| **Render blocks email ports** | SMTP on 25, 465 and 587 does not work on the free plan, it just times out | Send email over https. See F3 |
| **`eas.json` settings are for builds only** | An update published without the server address would break every phone | Solved in F10: the address is part of the code. Never put anything into `env` of `eas.json` that the app needs |
| **The laptop used the live database** | `Backend/.env` points at Atlas, so local tests wrote real records | F2 is the first thing to do |
| **`npm audit fix --force`** in `Frontend-Mobile` | Installs a much older Expo | Never run it |
| **Phone tests are slow** | Four minutes for each platform, longer when the computer is busy | Run iPhone and Android side by side with `--selectProjects` and `--maxWorkers=4`, in the background, and nothing else with them |
| **Render does not use the container** | It builds with its own command, so a check of `Dockerfile` says nothing about it | The job `render` in `checks.yml` does what Render does |
| **What fades in has no text yet** | In Chrome a test can read an empty name when the server answers before the page is drawn. On GitHub it failed once in four runs | Wait for what is visible, never for the server. To find such a test, slow the page down with `Emulation.setCPUThrottlingRate`, 6 is enough |
| **A busy computer breaks browser tests** | Chrome steps wait 8 seconds at most. On battery, during a Lenovo Vantage scan or with more than two files at once they fail without a reason | Plug the laptop in, look at the processor first, and run at most two files side by side |
| **`mongorestore` can do nothing and say nothing** | With the name of a database in its address, it only takes what came from a database of that name. Otherwise it restores nothing and reports success | `withoutDatabase` in `ops/tools.js`, and always count what arrived |
| **Docker does not start after a restart** | "backend crashed … dockerInference: The file cannot be accessed" | Start it with a double click, not from a program such as Claude. Never press "Reset to factory defaults", because it deletes all local databases |
| **PowerShell changes what it passes on** | Windows PowerShell puts an invisible character in front of everything it pipes into another program, and damages files that way | Never pipe files or keys in PowerShell without cleaning them on the other side |
| **Docker answers more slowly** | A request to a database in Docker takes 2 ms instead of 0.3 ms on Windows | Nothing. It only matters for how long tests take |
| **Adding a permission or native package** | Needs a new APK, an update over the air is not enough | Put all native packages of v2 into the first v2 APK. See part 5 |

---

## 5. The order of work

The order matters more than the features. Later steps lean on earlier ones.

```
Phase 1  Safety net      F11 → F2 → F1 → F4
                                      │
Phase 2  Foundation      email + F3 → F7 → F10
                          │                │
Phase 3  Everyday safety  │     F5, F6, F8
                          │         │
Phase 4  Sign-in codes    └──► F9 ◄─┘   needs email and devices, stays switched off until everyone has 2.0.0
                                │
Phase 5  Records         F12a, F12b
                                │
Phase 6  Release         one new app with everything, 2.0.0
```

**Changed on 2026-12-30:** the first plan built the new app after phase 2 and sent the rest as fixes over the air. The super admin wants all features first and one build at the very end. That saves builds, and people install only once. Until then, new features are tried with Expo Go, which has everything but fixes over the air and the app's own version.

| Phase | Why here | Finished when |
| --- | --- | --- |
| **1 Safety net** | Before anything is changed, records must be safe and mistakes must show at once | A backup was restored and checked, and a broken change cannot reach Render |
| **2 Foundation** | Email is needed by F3, F9 and F12b. The new app must be able to get fixes from its first day | A forgotten password works by email, and fixes can be sent and taken back |
| **3 Everyday safety** | Independent of each other. F6 brings the list of devices that F9 needs | Each works on a real phone, with Expo Go |
| **4 Sign-in codes** | The riskiest change: a mistake locks everybody out. By now there are backups, reports and quick updates | Everyone signs in with a code on a new device, and nobody is locked out |
| **5 Records** | Largest, and nothing depends on it | A real report opens in Excel and as a PDF |
| **6 Release** | | Everyone is on 2.0.0 |

**One APK for all of it.** It is built once, at the end, and has the native packages for everything: `expo-updates` (F10), `expo-local-authentication`, `expo-screen-capture` and `expo-crypto` (F5), `expo-device` and `expo-application` (F6, F7, F8). Until 2.0.0 is built, its line in `Frontend-Mobile/native.json` may be deleted and written again. After that, never.

**How to work:** a branch for each feature from `main`, a pull request, all checks green, then merge. Render only deploys `main`.

---

## 6. Each feature in detail

Each part has the same order: goal, design, steps, what can go wrong, tests, done when.

### F11. Keep the server awake

**Do this first, it takes minutes.** Render's free server sleeps after 15 minutes without visitors, and waking takes about a minute.

**Design**

- Use [cron-job.org](https://cron-job.org). It is free, asks as often as every minute, and sends an email when a request fails and when it works again. [UptimeRobot](https://uptimerobot.com) would do too: 50 addresses every 5 minutes for free.
- Address: `https://moneymanager-yt2i.onrender.com/api/v1/health/live`, every **10 minutes**.
- Use `live`, not `ready`. `live` does not touch the database, and it is the only address that is not counted by the limits.
- Let the same service send an email when the server does not answer twice in a row. That is free monitoring.

**What can go wrong**

- Render gives **750 free hours a month** for all free services together. One service that never sleeps needs 744 hours in a long month. It fits, but **there is no room for a second free service**, such as a test server. If the hours run out, Render stops the app until the next month.
- cron-job.org waits 30 seconds at most, and a sleeping server needs about a minute. So the very first request may count as failed. It still wakes the server.
- After 25 failures in a row, about four hours, cron-job.org switches the job off. Switch it on again after a long outage.
- Render may stop free services with unusual traffic. One small request every ten minutes is far from that.
- Atlas pauses a free database after 30 days without any connection. The server keeps connections open, so this does not happen while it is awake.

**Done when** the server answers in under a second at any time of the day for three days.

---

### F2. A separate database for development

**Goal:** nothing done on the laptop can touch real records.

**How it was built**

- `docker-compose.yml` in the main folder has two services, and only this computer can reach them:
  - `db`: `mongo:8.0` as a replica set with one member, because the server needs transactions. `127.0.0.1:27180`, with its data in a named volume. The health check makes the replica set the first time.
  - `mail`: [Mailpit](https://mailpit.axllent.org), a pretend inbox. Every email the local server sends appears at `http://127.0.0.1:8025` and never leaves the computer.
- `npm.cmd run db` and `db:stop` in `Backend`. They run in the main folder on purpose: started from `Backend`, Docker Compose reads `Backend/.env` with all its keys.
- **The guard is `Backend/src/db/address.js`,** the only place that decides which database is used. Unless `NODE_ENV` is `production`, every address that is not on this computer is refused, not only `mongodb.net`. The server, `npm run superadmin` and `npm run ai` all ask it.
- Tests and local use share the Docker server but not the database: `money_dev` for trying out, `money_test` for tests. `TEST_MONGODB_URI` can name another server, but only on this computer and only `money_test`.
- The replica set calls itself `127.0.0.1:27017` inside the container, which is another port outside. Therefore the address needs `?directConnection=true`. Transactions work with it.
- `src/db/local.js` and `localdb` are gone. Their old data in `%LOCALAPPDATA%\MoneyManager` had no records in it.
- **New consequence:** `superadmin` is the way back in when you are locked out, and it can no longer reach the real database by accident, so it needs two extra lines to do it on purpose. They are in DEPLOY.md, "Commands for the real server".

**What can go wrong:** Docker Desktop is not running. The server and the tests then say so, and what to do.

**Done when** the laptop works fully offline, its emails appear in Mailpit, all tests pass on the Docker database, and the server refuses the Atlas address.

---

### F1. Automatic backups

**Goal:** if Atlas, the account or a mistake destroys everything, at most about a day is lost.

**Be honest about what this can do:** the computer has to be switched on. If it is off for a week, there is no backup for a week. A missed backup is made up for within an hour after it is on again, and an email says when none has worked for two days.

**How it was built.** [ops/README.md](ops/README.md) explains it, [ops/RESTORE.md](ops/RESTORE.md) is the page for a bad day.

```
Windows Task Scheduler, every hour from 21:00, and as soon as possible after
        │
  Run-Backup.ps1          stops if there is one since 21:00, starts Docker Desktop if needed
        │
  container, in memory    1. mongodump from Atlas (an account that can only read)
        │                 2. encrypt with age, before anything is written to disk
        │                 3. open that file again and restore it into an empty database in memory
        │                 4. check it with the app's own rules
        │                 5. keep it, delete old ones
        │
  copy it to a cloud  →  tell healthchecks.io "it worked"  →  no message for two days  →  email to you
```

What turned out different from the first plan:

- **One container instead of two.** The empty database runs inside it, so nothing else can reach it, and nothing readable is ever written to a disk.
- **The encrypted file itself is checked.** Your private key is not on the computer, so the file is encrypted for a second key too. That one is made for each backup, only exists in memory and is lost afterwards.
- **Every hour instead of once.** Windows does not repeat a task that failed. This way a backup that failed without the internet is made up for within an hour, and otherwise the task stops at once.
- **A failure is told at once,** not only after two days. healthchecks.io hears "failed" and sends an email, and another one when it works again.
- **The daily run does not depend on the project.** It uses copies in `C:\MoneyManagerBackups\program` and a finished container. So nothing that is being changed here can break it. After a new version of the server, `Install-Backup.ps1` has to run again.
- **The address of the database is not in `ops/.env`.** This project is in a folder of OneDrive, and with that address anybody could read everything. It is in `C:\MoneyManagerBackups\settings.json`, scrambled by Windows for this account on this computer.
- **A backup with a problem is kept,** with `-problem` in its name. It is far better than none. As long as something is wrong, nothing old is deleted.
- **After a restore every ledger gets a new id.** Otherwise a phone that saved after the backup could believe that it is up to date, and show entries that no longer exist.
- **A restore never writes over anything.** It only accepts an empty database. A new name at the end of the address is enough.

**What is still to be done, by you:** the [emergency kit](ops/RESTORE.md#your-emergency-kit) (A2). It has been set up with the real database since 30 December 2026, with the second copy in Google Drive, and the first real backup was restored with the right figures.

**What can go wrong:** a wrong private key (setting it up asks for it a second time, and practising proves it), a home internet address that changes (Atlas then refuses, and the log says so), Atlas's limit of 10 GB of transfer in seven days (one dump is a few MB today), and `docker system prune -a`, which deletes the container's program. The log then says what to do.

**Extra, if it is there:** Atlas has daily snapshots for free databases as a private preview. If the option shows up in your Atlas account, switch it on too. It does not replace this.

**Done when** three backups in a row worked by themselves, one was restored by hand with the right figures, and leaving the computer off for two days sent an email.

---

### F4. Automatic tests and releases (CI/CD)

**Goal:** a mistake cannot reach the live server or anyone's phone, and releasing is one click.

**How it was built.** [DEPLOY.md](DEPLOY.md#from-a-change-to-the-real-server) explains it, with the settings on GitHub and Render.

| File in `.github` | When | What |
| --- | --- | --- |
| `workflows/checks.yml` | Every pull request, every push to `main` | All checks below, side by side |
| `workflows/security.yml` | The same, and weekly | CodeQL, a search for secrets with gitleaks, packages with known holes |
| `workflows/live.yml` | Daily, and by hand | Asks the real server a few harmless questions |
| `dependabot.yml` | Weekly | Offers updates of packages, in groups, so that it is one pull request and not twenty |

| Job in `checks.yml` | Steps |
| --- | --- |
| `server` | The database from `docker-compose.yml`, `npm test` with the rules for backups, `openapi.json` is up to date |
| `website` | Lint, tests, build, keep `dist` for the next job |
| `browser` | The built website in Chrome, in three parts side by side |
| `phone` | Types and lint, and the tests for `ios` and `android`, side by side |
| `render` | Builds and starts the server like Render does, with the settings of a real one, and asks it `ops/live.js` |
| `container` | The same with the container, for another host one day |
| `all good` | Needs all others. The one check that the rule for `main` asks for |

What turned out different from the first plan:

- **`after-deploy.yml` would have stopped every deploy.** Render waits until every check of a commit is finished and green. A check that waits for Render on the same commit waits forever, then fails, and then Render never deploys. Its questions are now asked **before** the deploy, to a server that was built the same way, and once a day to the real one.
- **`ops/live.js`** asks them. After a merge, `node ops/live.js` says whether the new version has arrived. For that, `/health/live` now has the `version`, which is the commit that Render built.
- **The audit of packages does not run in `main`.** A hole that somebody finds today must not keep an urgent repair from being deployed.
- **Expo's packages are not offered by Dependabot,** because only `npx expo install --fix` knows which versions fit together. **Its security updates are switched off:** for Expo they failed each time, and one red check of any kind keeps Render from deploying. The alerts stay on.
- **The workflow for phones came with F10:** `phones.yml` needs `EXPO_TOKEN`. That one belongs in a GitHub **environment** called `phones` that needs your click before it is used. Whoever has this token can put code on everyone's phone.
- **No path filters.** The machines are free for a public repository, and a check that is skipped by mistake is worse than four minutes.
- **Vercel is still connected** to the repository from earlier and builds a copy of the website on every push. Render waits for its check too, so it should be disconnected if nobody uses it.
- **An old `Backend/.env`** is in the very first commit, with one value called `JWT_TOKEN`. MoneyManager never used it. `.gitleaksignore` names it, so that only new findings raise an alarm.

Details that matter:

- Every action is pinned to a full commit, not a tag. `permissions: contents: read` everywhere unless more is needed.
- The repository is public, so **use `pull_request` and never `pull_request_target`.** Strangers' pull requests then get no secrets.
- GitHub's machines can be slower. `MONEY_SECONDS` gives each step in Chrome 30 seconds there instead of 8.
- The tests do not depend on the day or the time zone. They were run on Linux in UTC, and as if it were March 2028.

**What GitHub found first,** looked at on 30 December 2026:

| Finding | What it is |
| --- | --- |
| Seven times "Polynomial regular expression" in `language.js` and `understand.js` | No danger. These texts have 1,000 characters at most and one person may ask 30 times a minute. Of 214,000 nasty texts the slowest took 19 ms. Measure again if a limit is ever raised |
| "Insecure configuration of Helmet" in `app.js` | False alarm. The content security policy is our own, a few lines further down |
| "Bad HTML filtering" in `app.js` | False alarm. It only adds a word to our own `index.html` |
| Twelve holes in packages of `Frontend-Mobile` | In tools for testing and building, and in a part of `react-native-svg` for pictures made of text, which the app does not use. There is no repair yet that fits this version of Expo |
| Two secrets | The made-up address in the guide for backups, which now looks made up, and the unused `JWT_TOKEN` of the very first commit |

**Done on GitHub:** the rule for `main` is on, and a pull request that was broken on purpose could not be merged.

**What can go wrong**

- A test that fails now and then blocks a deploy. Repeat it on GitHub, and repair the test instead of getting used to it.
- Render's guide does not say what happens after a repeated check. If nothing is deployed, click **Manual Deploy**.
- Scheduled workflows in public repositories are switched off after 60 days without activity. Nothing important may depend on them.

**Done when** a broken pull request is blocked, a good one is live without any manual step, and the checks finish in about ten minutes. The first run took a little over three.

---

### F3. "Forgot password" by email

**Goal:** anyone can get back in by themselves, for free. This also builds the email service that F9 and F12b need.

**What exists already:** nearly everything. `sendCode` and `checkCode` in `recovery.js` handle `by: 'email'`, the pages exist in both apps, and guessing is limited. Only sending is missing, and SMTP cannot work on Render's free plan.

**Which service:** [Brevo](https://www.brevo.com), 300 emails a day for free, asked over https with `POST https://api.brevo.com/v3/smtp/email` and an API key. That is not blocked by Render.

**The domain.** `falconaut.in` already carries another live application. Email and websites use different entries, so they do not disturb each other, as long as nothing existing is changed. This is how it looked on 30 December 2026 (DNS at GoDaddy):

| Entry | What it is | What to do |
| --- | --- | --- |
| `falconaut.in` (A) and `www` (CNAME to CloudFront) | The other application | **Never touch** |
| `_dmarc` (TXT, `p=quarantine`) | A rule for the whole domain: emails that are not signed go to spam | **Keep it, and do not add a second one.** Only one is allowed, even if Brevo suggests it |
| `mail` and everything below it | Free | For Brevo |
| `money` | Free | For the address of the app, see A8 |

- Register `mail.falconaut.in` at Brevo, not the whole domain. Then its good or bad name as a sender never affects the other application. Brevo shows two or three entries to add, all below `mail`.
- Because of the `_dmarc` rule, **nothing may be sent before Brevo shows a green check for DKIM.** Unsigned emails would go straight to spam.
- Do not change the nameservers, although some guides suggest it. That would take the other application offline.
- Write down the entries before and after, for example as a screenshot of the GoDaddy page.

**How it was built.** [Backend/README.md](Backend/README.md#emails) explains it, and [DEPLOY.md](DEPLOY.md#emails) has every step for Brevo, GoDaddy and Render.

- `services/email.js` sends: to Brevo on a host, to Mailpit here. `messages.js` has the words. Codes go by **email first**. SMS stays in the code but off.
- **The daily budget** is one document, `emailbudget`: at most 250 of the 300 emails in 24 hours, and 50 of them are kept for codes. It only holds moments, never an address. F9 and F12b use `kind: 'code'` for what somebody needs to get in.
- **Only confirmed addresses get codes.** If an admin mistypes an email, a stranger would own the account otherwise. Everybody confirms their own under **Profile → Confirm your email**, on the website and in the v2 app.

What turned out different from the first plan:

- **Plain text only, no HTML.** Brevo adds a hidden picture to HTML that reports who has opened it, and leads links through an address of its own. Only paid plans can switch that off. So there are no large digits: the code stands alone in its own line.
- **Both tries have the same key** (`idempotencyKey`). So if only Brevo's answer got lost, nobody gets the email twice.
- **Confirming the address that is there already signs nobody out any more.** Before, it ended every session, also on phones.
- **There was no button for confirming.** It was hidden behind changing the address, and the phone had none. Now both apps show one until it is done.
- **The server refuses Brevo on this laptop,** so nothing that is tried out here can write to real people.
- **Five links an hour for each person,** because they go to any address that somebody types.

**What Brevo's guides say, and what they do not**

- It **blocks unknown internet addresses** as soon as there is a key, although the page said "Deactivated" before. The one of Render changes, so it has to be switched off.
- A new account could send at once. Its guides contradict each other about whether text without HTML is allowed: it is.
- **A key that is not used for 90 days is deleted.** Hopefully nobody forgets a password for longer than that. So the server asks Brevo once a day whether it would still send, and the daily look at the live server fails when it would not.

**What is still to be done, by you:** everyone else confirms their own address. Phones with version 1 cannot do that, so they use the website once. They also still say that codes go to the mobile number, until they get the v2 app.

**Done when** you signed out, forgot your password on purpose, and were back in with a code from your inbox.

---

### F7. "Please update"

**Goal:** the server knows how old an app is, and people hear when they need a new one, without ever losing a change.

**How it was built.** [DEPLOY.md](DEPLOY.md#a-new-version-of-the-app) has the settings and the steps.

- Every request of the phone app says what it is: `X-App: android 2.0.0 (12)`, from `Frontend-Mobile/src/lib/version.ts`. **No header means version 1.** F10 adds the id of the update behind it.
- **`GET /app`** is open to everyone and gives `latest`, `minimum`, `url` and `notes` from `APP_LATEST`, `APP_MINIMUM_BUILD`, `APP_URL` and `APP_NOTES`. They are read in `Backend/src/services/release.js`. Saving them on Render starts the server again.
- The app asks at the start and once a day, and again when a question did not get through (`src/state/release.ts`):
  - **newer one there:** a card on Home, which can be put away for a week,
  - **below the minimum:** the page "This version is too old" with a button to the download.
- **The rule that protects changes:** the server never answers a **save** with "too old". v1 would throw the change away. It only refuses **signing in**, with `400 UPDATE_APP` and words that v1 shows as they are.

**What the first plan did not have:**

- **A wrong setting could have locked everybody out,** for example a minimum above the newest build. Such a setting does not count now, on the server and once more on the phone, and the log says why.
- **The page waits for more than unsent changes.** It also waits until open sheets are closed, or somebody would lose the entry they are typing.
- **An app that is too old must not use up attempts.** It is refused before attempts are counted. Otherwise an old phone that tries again and again would lock its owner out of the website too.
- **Expo Go reports its own build number.** Without a check, every phone that tries the app out would have been "newer" or "too old" by chance. `EXPO_PUBLIC_PRETEND_BUILD` makes it possible to try it on purpose.
- Only Android builds are compared. An iPhone app (v4) counts its builds by itself and needs settings of its own.

**Done when** raising `APP_MINIMUM_BUILD` on Render shows the page on a test phone, and lowering it takes it away. That needs the first v2 APK. Until then it is tried in tests, and drawn with the real server code on the laptop.

---

### F10. Small fixes without a new APK

**Goal:** a corrected word or a fixed mistake reaches every phone in minutes.

**What can be sent this way:** everything in our own code and pictures. **Not:** new permissions, new native packages, a new Expo version. Those need an APK.

**How it was built.** [DEPLOY.md](DEPLOY.md#small-fixes) has the steps, for sending, taking back, and the settings.

- `expo-updates`, with `runtimeVersion: { "policy": "appVersion" }`. A fix only reaches apps with the same `version`.
- The app starts at once with what it has and loads a fix for the next start. It never restarts under someone's hands. An app that stays open looks once an hour (`src/state/fixes.ts`).
- **`.github/workflows/phones.yml`** does everything, with one choice for each step, and `ops/phones.js` behind it. It runs only from `main`, only after `all good`, and only after your click.
- **`Frontend-Mobile/native.json`** remembers Expo's fingerprint of the native part for each version. `node ops/phones.js native` compares it in every check, and once more before anything is sent. It gives the same result on Windows and on GitHub.
- **Profile → This app** shows the version, the build and the fix that is running. `X-App` tells it to the server too.

**What turned out different from the first plan:**

- **One app, not two.** With a `preview` and a `production` APK, the super admin would have used another app than everybody else. Expo can now change the channel inside the app. So everyone has the same APK, and **Get fixes first** in Profile, for the super admin only, listens to `preview`.
- **Everybody gets exactly what was tried.** The second step sends the same files again instead of making them once more.
- **The trap with the missing address is gone.** The address was a setting that `eas update` does not read from `eas.json`. Now it is part of the code, in `src/lib/address.json`. No settings at Expo are needed, and `app.config.js` is gone. The finished files are still searched for the address, and **before** they are sent, not after.
- **Only our own app knows the address,** recognised by its name on Android. Before, an app without a setting would have asked nobody. Now it would have been the real server, so Expo Go must not count as finished.
- **No percentages.** 10 % of three people is nobody. `eas update --rollout-percentage` is there when there are many more.
- **"Take back" goes one step further back each time.** Expo's own command would swap the last two, so the second click would bring the mistake back.
- **`expo-screen-capture` wanted to look at photos.** `blockedPermissions` in `app.json` stops that, and a test watches it.
- **One permission too many was blocked, and 2.0.0 closed at every start.** Since Android 14 the same package needs `DETECT_SCREEN_CAPTURE` as soon as the app starts. Expo Go has it by itself, so nothing here could show the mistake. The corrected app is 2.0.1. Before each new build, `ops/start.js` now starts the finished app on a pretend phone at GitHub, signs in, switches the app lock on and starts again without a connection.
- **The token at Expo is limited** to this account and the role Developer. It is only in the GitHub environment `phones`, and it is not there yet while packages are installed.

**Security:** signing updates is only in Expo's paid plans. So the Expo account and its token are what protects every phone. Two-step sign-in for Expo is a must.

**Free limit:** 1,000 people and 100 GB a month, as shown in your Expo account. A free account cannot be charged.

**The first v2 APK** is version 2.0.0 and has the native packages for all of v2: `expo-updates`, `expo-local-authentication`, `expo-screen-capture`, `expo-device`, `expo-application`. It only holds code for the processors of real phones (A6).

**Done when** a word changed on your phone without installing anything, and taking it back worked too.

---

### F5. App lock

**Goal:** someone who holds your unlocked phone does not see your money.

**Decided on 2026-12-30:** everybody chooses for themselves, and it is off until then. It has **a password of its own**, only for opening the app, with or without the fingerprint. Signing in still needs the normal password. The first plan used the PIN of the phone, but in a family more than one person knows that.

**How it was built** (`src/state/lock.ts`, `src/lib/finger.ts`, `src/features/lock`, `src/shell/Locked.tsx`)

- **Profile → App lock** is a switch. Switching it on asks for the app password twice: six digits on large keys, or letters for those who like that better. Then **Fingerprint, or password** or **Password only**. The finger has to work once before anybody relies on it.
- **The password always works,** so nobody is locked out by a wet finger. The PIN of the phone never opens it.
- **It locks** when the app is closed, and after some time in the background: at once, after 1 minute (default) or after 5 minutes.
- **The lock page lies over everything,** also over open sheets. They stay as they are below it, so a half typed entry is still there afterwards. The page is covered as soon as the app leaves the front, so nothing flashes up on the way back.
- **Hide in recent apps** is on by default and also stops screenshots. It is a switch of its own, because some people need screenshots.
- **Wrong tries:** after 5 there is a pause of 30 seconds, which gets longer. After 10 only the finger or the normal password opens it. They are counted before they are compared, so closing the app gives no free try.
- **Forgotten:** the password for signing in opens the app and switches the lock off. It needs the internet once. Nobody is signed out, and nothing that waits is lost.
- It belongs to one person on one phone, in the phone's encrypted storage, as a scrambled value. The server never hears of it. Changing it or switching it off needs the password or the finger first.

**What went wrong on the way, and is tested now:**

- An open sheet put itself in front of the lock's own back button, so "back" closed the form below the lock.
- Android calls the app "in the background" while the window for the finger is open. Without care, "At once" locks itself in a circle.
- A phone that never answers about the finger, or a clock that is set back, would have kept the app open for good.
- A face that is recognised from a simple picture does not count, because a photo can fool it.

**Good to say openly:** this protects the screen, not the files. A person with special tools and an unlocked phone could still read the app's storage. Whoever knows the PIN of the phone can add a finger of their own there. Encrypting the storage is possible later, see part 7.

**Done when** it was used for a week on a real phone without getting in the way.

---

### F6. Your devices

**Goal:** see where you are signed in, and sign out one lost phone. F9 also needs this list.

**How it was built** (`Backend/src/services/devices.js`, `models/Device.js`, `Frontend/src/domain/devices.js` with its copy, a sheet `Devices` in both apps)

- **Profile → Signing in → Your devices:** the one in your hands first, then the others with their last use, each with **Sign out** and one more question. With several others there is **Sign out all others**. Below stands what to do about a device that nobody knows.
- `GET /auth/devices`, `DELETE /auth/devices/:id`, and `DELETE /auth/devices` for all but this one. What belongs to somebody else answers 404.
- A device that was signed out notices with its next request, and a phone then clears its copy of the entries.
- **No internet address and no place** is stored or shown. A browser is only called by words from a list, such as "Chrome on Windows". A phone says its model, never the name that somebody gave it.

**What the first plan did not have:**

- **The list shows only what is signed in now.** A browser is signed out after 30 minutes without use, so a list of everything from the last 200 days would have been full of dead entries.
- **Each device gets a key,** or every sign-in would have been a new device. A browser keeps it in the cookie `mm_device`, a phone in its encrypted storage. The server only has a hash. The key changes with each sign-in, so a copied or planted one soon leads to nothing. **F9 uses the same key for "remember this device":** it only has to add `trusted` to the device.
- **The last use and the version of the app are on the session,** not on the device. So a request still needs one trip to the database, and one small write an hour.
- **Whoever was signed in before gets into the list as well,** the first time somebody opens it. "Signed in before version 2" was not needed.
- `endAccess` also deletes the devices: with a new password, "sign out everywhere", a new address, and when an admin switches the access off.

**For version 1** nothing changes. It gets the same answer as before, and is listed as "A phone, Version 1".

**Done when** signing out your phone from the website locks it at its next request. Tried in Chrome with two browsers, and in the tests of the phone.

---

### F8. Error reports for the super admin

**Goal:** when the app breaks for somebody, you know who, where and what, without asking and without seeing their money.

**How it was built** (`Frontend/src/domain/{report,reports,privacy}.js` with their copies, `Backend/src/services/{reports,watch,space,where}.js`, `ops/where.js`)

- **Profile → Error reports,** a card next to **People** and only for the super admin: the last three, how many are new, and the rest behind **See all**. A report says who, when, how often, page, version, phone and mistake, and what the person wrote. Buttons: **Copy**, **Solved**, **Delete**.
- **Where errors are caught.** Phone: `Crash.tsx`, the global handler, and promises nobody waited for. Website: `Trouble.jsx`, `error` and `unhandledrejection`. Server: `errors()` in `access.js`, for real mistakes (500) only.
- **On a phone it is written down first** and sent when there is a connection, at the latest at the next start. One problem is told once for each start. Nobody sends the report of somebody else who used the same phone.
- **The page after a crash asks** "What did you do just before?". That can be left out.
- **Told without looking:** a number on the card, and at most one email a day, without names.
- **A4, "Your privacy"** in both apps, with the switch of D8. The words are in one shared file.
- **A5, the size of the database** at the end of the list. From 70 % on it warns on the card and by email once a week. [DEPLOY.md](DEPLOY.md#when-the-database-fills-up) says what to do then.
- Requests: `POST /reports` (10 an hour, answers 202), `GET /admin/reports`, `GET`, `PATCH` and `DELETE /admin/reports/:id`.

**What the first plan had differently:**

- **Words are not cleaned, they have to be on a list.** The plan wanted to take amounts, names and quotes out of a message. But our own errors name bills without quotes, such as "Choose the first due date for Rent", and nobody could find all of that. Now only about twenty known sentences of JavaScript, React and Expo are sent, with at most the name of a part of the program. Everything else becomes "Error", and the place says enough.
- **It is called "Error reports",** because "Reports" is already the page with the figures.
- **There is no kind `message`.** What somebody writes belongs to the crash they saw. Numbers are taken out of it, because rule 4 also counts for reports.
- **The website needs no translation by hand.** The server has the maps of its own website and writes the real file and line into the report. Only a phone's report needs `ops/where.js`.
- **A map of each build** is kept by Expo (`buildArtifactPaths` in `eas.json`), and one of each fix by GitHub for 90 days. That changed the native part of 2.0.0, which is not built yet, so its line in `native.json` was written again.
- **"10-digit numbers with a space"** were not taken out of questions to the AI ("98765 43210"). Found here, and corrected for both.

**Tests:** many made-up messages with amounts, names, emails and notes, none of which may come through; a member and an admin get 403; the same crash twice is one report, also at the same time; a crash without a connection arrives later; the server's own mistakes appear; a website that is broken on purpose in Chrome. The translation of a real Android file gives the same lines as React Native's own tool.

**Done when** a crash made on purpose on your phone shows up in your reports with name and place, and nothing in it says anything about money. That needs the finished 2.0.0, because Expo Go shows its own red page first.

---

### F9. A code by email at sign-in

**Goal:** a stolen password alone opens nothing.

**This is the riskiest part of v2.** If email fails, nobody new gets in. So it is switched on in steps and can be switched off in minutes. **It is built and switched off.**

**How it was built** (`Backend/src/services/signin.js`, models `SignInCode` and `RecoveryCode`, `Frontend/src/domain/{account,recoveryCodes}.js` with their copies)

```
email + password ──► right? ──► known device? ──yes──► signed in
                       │              │
                       no             no
                       │              ▼
                 same words     a code goes to the email address
                 as always            │
                                code + "remember this browser"
                                      ▼
                          signed in, device is known
```

- `POST /auth/sessions` answers as before (201), or 202 with `{ step, ticket, to, wait, problem?, spare }`. `POST /auth/sessions/code` and `/auth/sessions/code/again` do the rest.
- **A known device:** a browser for 30 days, a phone until it signs out. It is the key of F6, with a date `trustedUntil`.
- **Trust ends** with a new password elsewhere, "sign out everywhere", a changed email, switched-off access, and signing out that device.
- **Confirming a password** has a request of its own, `POST /auth/confirm`, and needs no code.
- **After "Forgot password"** that device needs no second code, for a quarter of an hour.
- **The first right code confirms the address.** An admin who gives somebody a password can no longer sign in with it first.
- **Ten recovery codes** for the super admin under **Profile → Recovery codes**, to print.

**What the first plan had differently:**

- **Without an email there is still a way in.** The plan let the server refuse when the provider is down. Then the codes on paper would have had no place to be typed. Now the page opens anyway, says that no email could be sent, and takes a code from paper.
- **`npm run superadmin` prints recovery codes.** Otherwise the command for emergencies would have ended at a code that nobody can send.
- **Ten codes a day, not five.** Whoever works on a shared computer and does not want to be remembered needs one for each sign-in.
- **A mistake in `LOGIN_CODES` means "off",** and so does a server without emails. A slip of the finger must not lock everybody out.
- **The sixth digit does not send the form on the website.** It would have remembered the browser before somebody could say no.
- **The admin sees who is not ready:** "Has version 1 of the app", and whose address is not confirmed.
- **"Your devices" also shows remembered browsers** that are not signed in, with **Forget**. Otherwise nobody could take back the trust of a stolen laptop without choosing a new password.
- **A new password in the app** keeps the device it was typed on. All others need a code.

**Switching it on:** [DEPLOY.md](DEPLOY.md#codes-at-sign-in) has the steps and what to do before. Not before everybody has 2.0.0.

**What can go wrong**

- **Tricking people:** a fake page can ask for the code too. Codes by email do not stop that. The email says where the password was typed, and that nobody asks for the code by phone or message.
- **Honest limit:** with "Forgot password" by email *and* codes by email, **whoever controls the mailbox controls the account.** Everybody should protect their mailbox with two steps. For the super admin, a code from an authenticator app is stronger, see A3 in part 7.

**Tests:** all of `security.test.js` once more with codes for everybody; a ticket of somebody else, used twice, too old; ten right codes at once make one session; trust ends in each case above; email down; version 1; both kinds of code at the same time; and the whole way in Chrome, also with a code from paper.

**Done when** step 3 has run for two weeks and nobody was locked out.

---

### F12a. Export to Excel or PDF

**Goal:** a report that is good enough to print or send to an accountant, arranged and explained with AI, at most two a week.

**How the work is divided.** Entries, notes and names never go to the AI (rule 5), and a year of entries would be many times what Groq allows in a minute. So our own code reads the entries, works out every total and builds the file. The AI gets totals, each with an id, and writes what stands out. Every sentence is checked, and the figures are filled in here.

**Tried first, both are fine**

- **Indian scripts in the PDF:** real words in nine scripts look the same as in Chrome. So the PDF is made on the server with `pdfkit`, and not on the device.
- **Memory:** an Excel file with 20,000 entries takes 0.8 seconds and at most 75 MB, 2,000 lines of PDF 13 MB.

**How it was built** (`Backend/src/export`, `controllers/exports.js`, `Frontend/src/domain/exports.js` with its copy, a sheet `Export` in both apps)

- **Profile → Export:** this month, last month, this year, this and the last financial year, or other days. PDF or Excel. "1 of 2 left this week".
- **PDF:** key figures, what stands out, months with a chart, categories, bills, loans, goals, and every entry if somebody wants that (the last 2,000).
- **Excel:** seven sheets with real numbers and dates, in Indian grouping, with filters. Checked in Excel itself: no formula, no link.
- `GET /exports` says what is left, `POST /exports` answers with the file.
- **The limit** counts before the work begins, in `exports`. A file that failed does not count.
- One file at a time on the server. Nothing is stored.

**What the first plan had differently:**

- **The file comes as base64 in a normal answer,** not as a download of its own. Then signing in, asking for the password, errors and the contract work as everywhere else, in both apps.
- **The same report again within a day is free in both kinds,** not only in the other one. A lost download would have cost one of two.
- **What AI wrote is only remembered in memory** for that day, and not in the database. After a restart it may be asked again.
- **A year is compared with the same months of the year before.** The nine months right before a financial year say little to an accountant.
- **What only counts today** (the limit, the next salary, cash today) does not go to the AI for a time that is over.
- **The last financial year** has a button of its own, because that is the one for taxes.

**Tests:** all totals equal the page Reports for the same days, and the sheets add up to them; formulas stay text; the third in a week is refused with the day it is possible again; three at the same moment count right; AI off, busy or writing nonsense; 20,000 entries; an empty time; odd letters; no name and no note in what AI gets; and both files in Chrome.

**The real AI was asked twice,** on 31 December 2026, each time with a made-up report:

- Reading what would be sent showed a mistake before anything was: AI got the nine months right before as "before", while the tables compare with the year before. Now both use the same time, and a test compares them. What only helps on the day itself, such as "days until the next salary", is not sent for a report any more.
- 120B used up its 1,600 tokens with thinking and wrote nothing. 20B stepped in after three seconds. Reports now have 2,400 tokens and less effort.
- Every figure of 20B was right, and a sentence with a "5%" of its own was left out by the check. But it chose small changes and wrote in the present tense. The instructions now say what to look for first, and to write as about a time that is over.
- The second time 120B answered by itself, in two seconds and with one request, and chose what matters. But it called December "the costliest month", and that was May. The amount was right, so the check let it pass. Now our own code works out what is the first and the last of its kind, tells the AI, and refuses every "most" and "cheapest" about anything else. The real answer went through the new check again, and only the false sentence was left out.
- The same check now guards the chat, the insights and the explanations (`Backend/src/assistant/ranks.js`, branch `check-the-most`). Nothing else about them changed, and the AI gets the same as before. It was tested with more than 60 made-up sentences and not with the real AI. A sentence that says "the most" about something the app cannot rank is dropped as well.
- Found on the way: the app's own fixed sentence "Fruit changed the most" named the largest change in the direction of the total. If something else changed more the other way, it was not true. It now says "rose the most" or "fell the most". The month review and the report look at both directions, so their "changed the most" was always true and stays.

**Done when** you would be happy to hand the PDF to an accountant, and the figures match the app.

### F12b. Delete my own account

**Goal:** people can leave by themselves, and it is really gone afterwards.

**What exists already:** the super admin can delete an account. It is closed at once, can be restored for 30 days, and `db/cleaner.js` then erases everything.

**Design**

- **Profile → Signing in → Delete my account.** The page says what happens, and offers to save a backup first.
- `DELETE /me` with the password. With F9 also a fresh code. The answer signs out every device.
- It sets the same `removed` date as today, so restoring and erasing need no new code. New action `left` in the history.
- An email confirms it: "Your account is closed and will be erased on 3 March. If this was not you, contact …".
- **The super admin cannot do this.** There must always be one. The page explains how to hand the role over first.
- `eraseAccount` must also cover the new collections: `devices`, `reports`, `exports`, sign-in codes and recovery codes. **Every new collection with a person in it must be added there.** Write a test that goes through all models and fails if one with `user` or `owner` is forgotten.
- Backups on your computer still hold the person for up to 12 months. Say so honestly on the page.

**Tests:** wrong password, super admin refused, all devices out, restore within 30 days brings everything back, after 30 days nothing is left in any collection.

**Done when** a test account closed itself, came back, closed again and was erased completely. That happened in the tests, with made-up accounts only.

**How it was built** (`Backend/src/services/leaving.js`, `Frontend/src/domain/leaving.js` with its copy, a sheet `Leave` in both apps)

- `DELETE /me` takes the password. For whoever needs a code to sign in (`LOGIN_CODES`), the first request answers `202` and sends one, and the second one has it. There is a separate email for it, which says that this code deletes the account.
- `eraseAccount` already covered every collection. The new test writes something into each of them and names what is left. It was tried by forgetting three on purpose.
- What was not sent yet is sent first, so that an account which comes back is complete. Without a connection nothing is deleted.
- On the phone the copy of the entries, the app lock and the stored address go too.

What turned out different from the first plan:

- **The email names nobody to contact.** It says "the person who runs MoneyManager". The address of the super admin is not given out.
- **Only confirmed addresses get that email,** like everything else.
- **The history shows it,** although it never shows anything else that people do with their own account. Otherwise the super admin would wonder where somebody went.
- **After restoring a backup** somebody who left since then is there again. [RESTORE.md](ops/RESTORE.md) says so.

---

## 7. What I would add

Things you did not ask for. In order of how much they help.

| | What | Why | When |
| --- | --- | --- | --- |
| **A1** | **Two-step sign-in for GitHub, Atlas, Render, Expo, Brevo, GoDaddy and your mailbox** | Whoever gets into one of them gets around everything in this plan | Today |
| **A2** | **An emergency kit** on paper or in a password manager: the backup key, recovery codes, a copy of the Android signing key (`eas credentials`), and which account belongs to what | If the laptop is stolen, you can still get everything back | Phase 1 |
| **A3** | **Authenticator app codes** for the super admin, instead of email | Free, works without email, and a stolen mailbox is not enough. Small once F9 exists | After F9 |
| **A4** | **A page "Your privacy"** in both apps: what is stored, who can see what, what goes to AI, what is in a report, how to leave | F8 sends names to you, so people should know. Google Play will need it in v3 anyway | With F8 |
| **A5** | **Watch the database size** in Reports. The free limit is 0.5 GB. Warn at 70 % | When it is full, nobody can save | With F8 |
| **A6** | **A smaller APK.** It is 107 MB because it holds code for four kinds of processors. Real phones need two | Faster to send and install | The v2 APK |
| **A7** | **Encrypt the copy of the ledger on the phone** with SQLCipher, which `expo-sqlite` supports | Protects the files, not just the screen. Does not work in Expo Go, so developing gets harder | v3 |
| **A8** | **An address of its own:** `money.falconaut.in` instead of `moneymanager-yt2i.onrender.com` | Every APK has the server's address built in. With your own address you can move to another host one day without a new APK, and it looks trustworthy. Free on Render | Phase 2, before the APK |

### A8 in detail

[DEPLOY.md](DEPLOY.md#an-address-of-your-own) has the steps, in the order that matters.

- `money.falconaut.in` is a CNAME to Render, which makes the https certificate by itself. Two own addresses are free.
- **The old address stays switched on.** Version 1 on phones only knows that one. `node ops/live.js` asks both, every day.
- **Pages at the old address lead to the new one,** never requests to `/api/v1`. For now, not for good (302), so that it can be taken back.
- **A second setting, `OLD_APP_URL`,** which the first plan did not have. The server only accepts changes from its own address. Somebody who has a page open during the move would get a 403 for the next save, and the apps throw away what is refused. A test in Chrome showed exactly that. Now such a page may save until it is loaded again.
- The new address is in `Frontend-Mobile/src/lib/address.json` and `tests/server.test.ts`, so the first v2 APK has it.
- Everyone signs in to the website once more, because cookies belong to an address. That is before F9, so nobody needs a code for it.
- `mail` and `money` must stay two names. A name with a CNAME cannot have the other entries that email needs.

**What I would not do:** a second server for testing (the free hours do not allow it, Docker does the job), and AI that sees single entries.

---

## 8. Testing and release

### For every feature

1. Write the contract first: request in `bodies`, answer in `answers.js`, then `npm run contract`.
2. Server with tests. `security.test.js` tries new requests by itself, `negative.test.js` needs one good example of each new request that saves something.
3. Website, then phone. Shared code in `Frontend/src/domain`, then copy it over with its `.d.ts`.
4. Light and dark, small phone and tablet, without a connection, with a screen reader.
5. The old app: does version 1 still save and sync? Keep `golden` answers of v1 and compare.
6. Guides: folder README, settings, table of collections, this checklist.

### Corrected on the way

- **The daily amount is never more than there is.** Somebody with ₹100 left on 30 December, a limit of ₹20,000 and payday on the 1st was shown ₹10,000 a day. The limit was shared over the days that were left, and nobody asked for the money. Now the smaller of two amounts counts: what the limit allows, and what there really is until payday without bills, loans and goals. [Frontend/README.md](Frontend/README.md#what-somebody-can-spend-a-day) has the rule.
- **Long names stay in their place** on every page. `long-names` in `Frontend/tests/browser/looks.mjs` opens them all with a whole sentence, and with a word that has nowhere to break.
- **A sentence does not become a category.** "I bought a top for rs 700" on the quick line makes a category "Top". A longer sentence stays the note, and the form asks for the category.
- **Phones with version 1 still show the old daily amount** until they have the first v2 APK. What they save is right, only this figure is not.

### Commands

| Where | Command | What |
| --- | --- | --- |
| `Backend` | `npm.cmd run db` | Starts the Docker database and the pretend inbox. Needed once, before any test |
| `Backend` | `npm.cmd test` | All server tests and the rules for backups, about 75 seconds. Two minutes on battery |
| Main folder | `node ops/live.js` | Whether the real server runs what is in `main`, and answers |
| `Backend` | `npm.cmd run contract` | Writes `openapi.json` after a change that is meant |
| `Backend` | `npm.cmd run e2e`, `e2e:assistant` | The website in Chrome from sign-in to sign-out |
| `Frontend` | `npm.cmd run lint`, `test`, `build`, `test:browser` | All website checks |
| `Frontend-Mobile` | `npm.cmd run typecheck`, `lint`, `test` | All phone checks, about 8 minutes |

### Releasing 2.0.0

1. A backup by hand, and check that it can be restored. See [ops/README.md](ops/README.md#every-day).
2. Merge everything. Render deploys after the checks. All switches (`LOGIN_CODES`, `APP_MINIMUM_BUILD`) are still off. Then run `ops\Install-Backup.ps1` again, so that backups are checked with the new code.
3. **Actions → Phones → Build a new app**. It is started on a pretend phone first, see `ops/start.js`. Then compare the signing certificate. It must be this one, or nobody can update:
   `8cb5383395e1ff4934e9020655381da42d5a5fe0e40f71a50a65456c827f8974`
4. Install it **over** version 1 on your phone. Entries, sign-in and waiting changes must still be there.
5. Use it for a week, then send it to everyone.
6. When everyone has it (devices list), raise `APP_MINIMUM_BUILD`, then switch on `LOGIN_CODES` step by step.

### If something goes wrong

| What | How to go back |
| --- | --- |
| The server | Render → earlier deploy → Rollback. New fields are optional, so the old version still reads everything |
| A fix on the phones | GitHub → Actions → Phones → **Take the last fix back from everybody** |
| Sign-in codes | `LOGIN_CODES=off` on Render |
| Records | `ops/RESTORE.md` |

---

## 9. Checklist

**Before starting**
- [x] D1 decided: `falconaut.in`, next to the other application
- [x] D2 to D9 decided and written into part 2
- [ ] A1: two-step sign-in everywhere
- [x] The free limits in part 10 are still the same

**Phase 1: safety net**
- [x] F11 The server stays awake, and an email comes when it is down
- [x] F2 Docker database and Mailpit, the laptop refuses the Atlas address
- [x] F1 built, and tried with made-up records
- [x] F1 set up with the real database, and restored once by hand with the right figures
- [ ] F1 three backups in a row by themselves, and an email after two days without one
- [x] A2 Emergency kit, the list is in `ops/RESTORE.md`
- [x] F4 built, all checks run on GitHub
- [x] F4 The rule for `main`, a broken change is refused
- [x] F4 Render waits for the checks. It did not deploy when one of them failed

**Phase 2: foundation**
- [x] F3 Brevo with `mail.falconaut.in`, the other application still works
- [x] F3 built, and tried from the first email to the new password with the pretend inbox
- [x] F3 "Forgot password" works with real emails, tried by the super admin
- [ ] F3 Everybody else has confirmed their address
- [x] A8 built: old pages lead to the new address, and an open page can still save
- [x] A8 `money.falconaut.in` switched on, the old address still works for version 1
- [x] Two mistakes of version 1 corrected before going on: the daily amount after a start, and long names. See part 8
- [x] F7 built: the app says its version, `/app` answers, the card and the page work with pretend builds
- [x] F10 built: sending, taking back and all protections, tried with a pretend Expo
- [x] F10 The environment `phones` on GitHub, only for `main` and only after a click

**Phase 3: everyday safety**
- [x] F5 App lock built, with a password of its own and the finger
- [ ] F5 Used on a real phone with Expo Go: finger, wrong finger, password, sharing a backup
- [x] F6 Your devices, on the website and in the phone app
- [x] F8 Error reports, with A4 (privacy page) and A5 (database size)

**Phase 4: sign-in codes**
- [x] F9 built, and switched off
- [ ] F9 Ten recovery codes printed by the super admin
- [ ] `super`, then `admins`, then `everyone`

**Phase 5: records**
- [x] F12a Try-outs for Indian scripts and memory, then the export
- [x] F12a A report with words of the real AI
- [ ] F12a A report shared from a real phone
- [x] F12b Delete my account, `eraseAccount` covers every collection
- [ ] F12b A test account on the real server closed itself, came back and was closed again

**Phase 6: release**
- [ ] The one new app is built, has the right certificate, and was installed over version 1
- [ ] F10 A word changed on a phone without installing anything, and taking it back worked
- [ ] F8 A crash on purpose on a real phone arrives, and `ops/where.js` finds its line with the map from expo.dev
- [ ] F7 The page "too old" comes and goes on a real phone
- [ ] 2.0.0 with everyone, guides updated, this file marked as done

---

## 10. Facts, limits and sources

Checked twice on 30 December 2026, the second time when v2 was started. **Check them again after a longer break,** free plans change.

| Service | Free limit that matters | Source |
| --- | --- | --- |
| Render | Sleeps after 15 minutes, wakes in about a minute. 750 hours a month for all services together. SMTP ports 25, 465 and 587 blocked. Files on the server are lost at every restart | [Free instances](https://render.com/docs/free) |
| Render | Data sent out and build minutes are limited too, see the dashboard under Included Usage. Without a payment method nothing is charged: free services stop until the next month, or new builds do | [Free instances](https://render.com/docs/free) |
| Render | Can wait for GitHub's checks before deploying. "Skipped" counts as good, no checks at all means no deploy | [Deploys](https://render.com/docs/deploys) |
| MongoDB Atlas | 0.5 GB with indexes, 100 operations a second, 500 connections, 10 GB in and out in seven days. Pauses after 30 days without a connection. Snapshots only as a private preview | [Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |
| Brevo | 300 emails a day. Free addresses such as Gmail are replaced as the sender. Every email says "Sent with Brevo" at the end | [Free plan](https://help.brevo.com/hc/en-us/articles/208580669), [Sender rules](https://help.brevo.com/hc/en-us/articles/14925263522578) |
| Render | Two own addresses for free, with https. The `onrender.com` address stays unless it is switched off | [Custom domains](https://render.com/docs/custom-domains) |
| GitHub Actions | Free without limit on standard machines for public repositories | [Billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| GitHub Actions | Private repositories get computing time worth 12 dollars a month, about 2,000 minutes on Linux | [Billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| GitHub Actions | Scheduled workflows in public repositories stop after 60 days without activity | [Events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) |
| Expo builds | 15 Android builds a month. Free accounts cannot be charged | [Plans](https://docs.expo.dev/billing/plans/) and your account |
| Expo updates | 1,000 people and 100 GB a month. Signing updates needs a paid plan | [Code signing](https://docs.expo.dev/eas-update/code-signing/) and your account |
| cron-job.org | Free. Up to once a minute, waits 30 seconds for an answer, emails about failures, switches a job off after 25 failures in a row | [Questions and answers](https://cron-job.org/en/faq/) |
| UptimeRobot | 50 addresses, every 5 minutes | [Pricing](https://uptimerobot.com/pricing/) |
| healthchecks.io | 20 checks for free | [Pricing](https://healthchecks.io/pricing/) |
| Groq | The app's own limits are in `Backend/src/ai/settings.js`: 10 requests and 8,000 tokens a minute, 100 requests and 200,000 tokens a day for each model | [AI-ASSISTANT.md](Backend/AI-ASSISTANT.md) |

**Not checked, so find out first:** how Brevo treats a new account on its first day, whether the 100 GB for updates still belong to Expo's free plan, and whether pdfkit joins Indian scripts correctly.

### To start v2 with Claude

Open this folder in a new session (not a worktree, unless this file is committed) and paste:

```text
Build version 2 of MoneyManager. V2-PLAN.md in this folder is the source for everything.

START
1. Read V2-PLAN.md completely. Then read README.md, DEPLOY.md, Backend/README.md,
   Backend/AI-ASSISTANT.md, Frontend/README.md and Frontend-Mobile/README.md.
2. Check git status and that no other session is editing these files.
3. Check the free limits in part 10 again. Tell me only what has changed.
4. Run all tests once, so we know that version 1 is healthy before we change it.
5. Show me a short plan for the first phase, then start.

HOW TO WORK
- Follow the order in part 5. One phase at a time, one feature at a time.
- I accept the defaults of decisions D2 to D9.
- Follow every rule and trap in part 4, above all: free only, no real records in tests,
  nobody sees other people's money, AI gets totals only, and version 1 on phones must
  keep working.
- Use a branch for each feature. Test it fully, also the parts that did not change.
- Keep the design, the folder structure and the code style as they are.
- After each feature, update V2-PLAN.md (tick it off in part 9 and correct what turned
  out different) and the guides.

ASK ME FIRST
- Before merging into main or pushing to it, because Render then deploys it.
- Before anything that touches the live database, the live server, DNS, or real people.
- When I have to do something myself: create an account, enter a key or password, or
  change something at GoDaddy, Render, Atlas, Brevo, GitHub or Expo. Give me exact steps.
  Never ask me to paste a password or key into the chat.
- Never change the existing entries of falconaut.in. Another live application uses them.

AFTER EACH FEATURE, TELL ME IN SIMPLE WORDS
- What works now, and how I can try it myself.
- What was tested, and honestly what was not.
- What comes next.

Start now with phase 1.
```

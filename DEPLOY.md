# Putting MoneyManager online

Three steps, in this order: the server, then a check, then the phone app. The website is part of the server, so it needs no place of its own.

## 1. The server

Choose a host that keeps a program running all the time, such as Render, Railway, Fly.io or a small server of your own. Hosts that only start code for each request, such as Vercel or Netlify, do not fit. **Run exactly one copy.** The limits on sign-in attempts and on AI are counted inside the program.

**On Render** it runs without the container, with the build command below and `NODE_VERSION` 22. GitHub builds and starts it the same way before every deploy, in the job `render` of `checks.yml`, so change the command in both places.

**With the container.** Point the host at this repository. `Dockerfile` builds the website and the server together.

**Without it.** Use Node 22.17 or newer and these commands, from the main folder:

- Build: `npm --prefix Frontend ci && npm --prefix Frontend run build && npm --prefix Backend ci --omit=dev`
- Start: `node Backend/server.js`

If the host installs with `NODE_ENV=production` already set, the website's build tools are left out. Then write `npm --prefix Frontend ci --include=dev` instead.

**Settings.** Type them into the settings page of the host. Never upload your `.env` file.

| Setting | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | The address of your Atlas database |
| `PUBLIC_APP_URL` | The https address people will open, such as `https://money.example.com` |
| `OLD_APP_URL` | Only after the website moved: where it was before. See [An address of your own](#an-address-of-your-own) |
| `TRUST_PROXY` | How many proxies stand in front of the server. Leave it empty for one, which is usual. See the check below |
| `PORT` | Most hosts set this themselves. Otherwise 4080 |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `MAIL_FROM` | For codes and links by email, see [Emails](#emails). Without them, "Forgot password" says that it is not set up |
| `APP_LATEST`, `APP_MINIMUM_BUILD`, `APP_URL`, `APP_NOTES` | Only once there is a newer phone app. See [A new version of the app](#a-new-version-of-the-app) |
| `GROQ_API_KEY`, `AI_PRIMARY_MODEL`, `AI_BACKGROUND_MODEL`, `AI_KEY_REPLACED`, `AI_FREE_PLAN_CONFIRMED` | The same as on your computer, if AI should work |

**The database.** Put it in the same region as the server, or as close as it gets. Opening the app takes three trips between the two, and a save takes four, so a distant database makes everything feel slow. In Atlas:

- Under Network Access, allow the outgoing address of the host. Allow every address (`0.0.0.0/0`) only if the host has no fixed one, and then use a long random database password.
- Give the server a database user of its own that can only read and write this one database, plus `dbAdmin` on it for the rules and indexes.
- The free plan has no backups. [ops](ops/README.md) makes an encrypted one every day on your computer, and [RESTORE.md](ops/RESTORE.md) says how to get everything back. **Profile → Backup** saves only your own entries.

**Before the first start:** change the database password if anyone else has ever seen it, and make the password of the super admin a new one that is used nowhere else.

### An address of your own

The address of the server is built into the phone app, so an app that people have keeps asking the old one for years. With an address that belongs to you, the server can move to another host without a new app. Here it is `money.falconaut.in`.

**In this order,** so that nobody notices anything:

1. **Render** → the service → **Settings → Custom Domains**: add `money.falconaut.in`. Render then shows which entry it wants. The old address stays switched on.
2. **GoDaddy** → DNS of `falconaut.in`: **add** one entry, and change none that is there. Type `CNAME`, name `money`, value `moneymanager-yt2i.onrender.com`.
3. **Render:** press **Verify**, and wait until the certificate is there. Then `https://money.falconaut.in/api/v1/health/ready` says `{"ready":true}`.
4. **Render → Environment,** both at once, and then deploy:

   | Setting | Value |
   | --- | --- |
   | `PUBLIC_APP_URL` | `https://money.falconaut.in` |
   | `OLD_APP_URL` | `https://moneymanager-yt2i.onrender.com` |

5. **`node ops/live.js`** asks both addresses.
6. **cron-job.org:** change the address of the job to the new one.

What happens then:

- Whoever opens a page at the old address is led to the new one, with everything behind the `#`. Links in old emails keep working.
- **Everyone signs in to the website once more,** because a browser keeps a sign-in for one address only.
- A page that was open during the move can still save, until it is loaded again. That is what `OLD_APP_URL` is for. Without it the server refuses, and the app throws away what was typed.
- Phones notice nothing. Those with version 1 keep using the old address, so **it may never be switched off** while anybody has that version.
- To go back, swap the two settings.

### Emails

They are for codes when somebody forgot their password, and for links that confirm an address. Free hosts block the usual ports for email, so they go through [Brevo](https://www.brevo.com) over https: 300 a day for free, without a payment method.

1. **Make a Brevo account** and fill in what it asks for. It may take a day or two until Brevo has looked at a new account and lets it send.
2. **Add the domain.** In Brevo, open **Senders, domains, IPs → Domains → Add a domain** and type `mail.falconaut.in`, never `falconaut.in` alone. Leave the branded subdomain empty. Then choose **Individual DNS records** and **Manual**, not what is recommended: the other ways let Brevo change entries at GoDaddy.
3. **Take a picture of the DNS page at GoDaddy** as it is now. Another live application uses this domain.
4. **Add the entries that Brevo shows,** and only add. Never change or delete one that is there, and never change the nameservers. GoDaddy puts `.falconaut.in` behind every name by itself, so leave that part out:

   | Brevo shows the name | Type at GoDaddy |
   | --- | --- |
   | `mail.falconaut.in`, or nothing | `mail` |
   | `brevo1._domainkey.mail.falconaut.in` | `brevo1._domainkey.mail` |
   | `brevo2._domainkey.mail.falconaut.in` | `brevo2._domainkey.mail` |
   | `_dmarc.mail.falconaut.in` | `_dmarc.mail` |

   **If it asks for `_dmarc` without `mail`, leave that one out.** It exists already and belongs to the whole domain. Only one is allowed.

5. **Press Authenticate** in Brevo until everything has a green check. That can take from a few minutes to a day. Before that, every email would end up in spam.
6. **Add the sender** `MoneyManager` with `no-reply@mail.falconaut.in`.
7. **Make an API key** under **SMTP & API → API keys**, not an SMTP key. Without expiry, **Restricted**, with **Transactional email** on **All** and everything else on **None**. Put it straight into the settings of the host, together with the other two:

   | Setting | Value |
   | --- | --- |
   | `EMAIL_PROVIDER` | `brevo` |
   | `EMAIL_API_KEY` | The key |
   | `MAIL_FROM` | `MoneyManager <no-reply@mail.falconaut.in>` |

8. **Let the server in.** The address of a free host changes, and Brevo blocks every address that it does not know as soon as there is a key. Open **Security → Authorized IPs** and press **Deactivate for API keys**. Reload the page to see that it stays.
9. **Try it.** In `Backend`, `npm.cmd run email you@example.com no-reply@mail.falconaut.in` asks for the key and shows what Brevo says. Then, in the app, open **Profile → Confirm your email**, and look into the spam folder too. If nothing arrives, the log of the server says why.
10. **Everyone confirms their own address** like this, once. Codes only go to confirmed ones.

**It is watched.** Brevo deletes a key that was not used for 90 days. So the server asks Brevo once a day whether it would still send, without sending anything, and GitHub looks at the answer each day. An email from GitHub about **Live server** that says "can send emails" means: look into the log of the server.

## 2. Check it

1. `https://your-address/api/v1/health/ready` must say `{"ready":true}`. Give this address to the host as its health check.
2. `https://your-address/api/v1/health/live` shows your own internet address next to `you`. Compare it with what "what is my IP" says. If it is different, change `TRUST_PROXY` to 2, then 3, until it is right. A wrong number means that everyone shares one limit for sign-in attempts, or that a stranger can get around it.
3. Open the website, sign in, add an entry and undo it.

From then on, `node ops/live.js` in the main folder asks all of this and a little more. It compares the version of the server with `main` on GitHub.

## 3. The phone app

You need a free account at [expo.dev](https://expo.dev). For the stores you also need Google Play (paid once) or Apple's developer programme (paid every year).

1. **The app's permanent name** on Android is `in.falconaut.moneymanager`, in `Frontend-Mobile/app.json`. It can never change after the first release. An iPhone app still needs a `"bundleIdentifier"` inside `ios`.
2. **The server's address** is in `Frontend-Mobile/eas.json`, in `EXPO_PUBLIC_API_URL`, without a `/` at the end, and once more in `app.config.js`. A build stops if the two are not the same. If the server moves, change both.
3. **Build a version to try.** The app belongs to the Expo project in `app.json`. From `Frontend-Mobile`:

```powershell
npx.cmd eas-cli@latest build --platform android --profile preview
```

It gives a link to an `.apk` file that you can install on your own phone and send to a few people. Expo keeps the key that signs the app. Always use this same project: Android refuses an update that is signed with another key. `.easignore` says which files Expo gets, and that is only `Frontend-Mobile` without settings or keys.

4. **Try it on a real phone:** sign in, add an entry in flight mode and see it arrive afterwards, ask the assistant something, save a backup file, switch the nightly reminder on, sign out.
5. **Build for the store** with `--profile production` instead. The build number goes up by itself. For a later release, also raise `version` in `app.json`.

**What the stores ask for:**

- A privacy policy at a public address. It should say that entries are kept in your database, that accounts are made by an admin, and that questions go to Groq only for people who have switched AI on.
- How someone gets their account deleted. In MoneyManager an admin does that, so give an address to write to.
- An account for the reviewer, because nobody can sign up in the app. Make a new member for it, never your own.
- Android asks for no more than internet, whether there is a connection, vibration and notifications. Backup of the app's data to Google is off, because it holds money records.

### A new version of the app

Phones do not get a new app by themselves. These four settings on the host tell people about it:

| Setting | Example | What it does |
| --- | --- | --- |
| `APP_LATEST` | `2.1.0 (15)` | The newest version, and its build in brackets. Both are on the page of the build at expo.dev |
| `APP_URL` | `https://drive.google.com/file/d/…` | Where people get it. It has to start with `https://` |
| `APP_NOTES` | `Faster reports and an app lock.` | One sentence about what is new. It can stay empty |
| `APP_MINIMUM_BUILD` | `12` | The oldest build that may still be used. Leave it empty as long as old ones do no harm |

1. Put the `.apk` where everyone can download it, and open the link in a private window to see that it needs no sign-in. In Google Drive that is **Share → Anyone with the link**.
2. Set `APP_LATEST`, `APP_URL` and `APP_NOTES` in the settings of the host, and save. The server starts again with them.
3. Phones ask once a day. Whoever has an older build sees a card on Home, and can put it away for a week.
4. **Only if an old version must go,** set `APP_MINIMUM_BUILD`. Older ones then show "This version is too old" with a button to the download. That happens only after everything that waited on the phone was sent, never while somebody is typing, and never without a connection. Lower the number, and the page goes away.

- **A mistake in these settings locks nobody out.** Without a good address, or with a minimum above the newest build, the setting does not count. The log of the server then says what is wrong, in the line that starts with "The phone app:".
- **Version 1 knows nothing of this.** It never shows the card or the page. With a minimum it can still save, but nobody can sign in with it again. It then says "Install the new version of MoneyManager to sign in." So send the link to everyone with version 1 yourself.
- **Install the new one over the old one.** Whoever deletes the old app first loses what was not sent yet.

## From a change to the real server

GitHub tests every change by itself, and Render only takes what passed. The files are in `.github`.

1. **Make a branch,** change something, push it, and open a pull request on GitHub.
2. **`Checks` runs everything** in about four minutes: the server on the same database as here, the website, the built website in Chrome, the phone app as iPhone and as Android, and the server once more, built and started like on Render. `Security` looks for known kinds of mistakes, for passwords and keys, and for packages with known holes.
3. **Merge it** once `all good` is green. The rule for `main` does not allow it earlier.
4. **The same checks run once more in `main`.** When all of them are green, Render builds the new version and only switches to it when it is ready. To see that it has arrived: `node ops/live.js`.

| File | When | What for |
| --- | --- | --- |
| `workflows/checks.yml` | Every pull request, and `main` | Everything that has to work |
| `workflows/security.yml` | The same, and every Monday | Mistakes, secrets, packages |
| `workflows/live.yml` | Every day at 9:20, and by hand | Asks the real server the questions of `ops/live.js` |
| `dependabot.yml` | Every week | Offers new versions of packages as pull requests |

- **A check is red, and the change cannot be the reason?** Open it and choose **Re-run failed jobs**. Pictures of a failed step in Chrome are under **Artifacts** of that run. After a repeated run in `main`, Render may need a click on **Manual Deploy**.
- **Render looks at every check of a commit,** also those of other services that are connected to the repository on GitHub, such as Vercel. If one of them fails, nothing is deployed, even when `all good` is green. Disconnect what is not used.
- **No other workflow may start when something is merged and then wait for Render.** Render waits for all checks of a commit, so both would wait for each other.
- **After a rollback, Render stops deploying by itself.** Switch **Auto-Deploy** on again when the mistake is repaired.
- **An old finding in `Security`** that is harmless belongs in `.gitleaksignore`, with the reason.

### Settings outside the code

Once, in this order:

1. **Render** → the service → **Settings**: set **Health Check Path** to `/api/v1/health/ready`, and **Auto-Deploy** to **After CI Checks Pass**.
2. **GitHub** → the repository → **Settings → Rules → Rulesets → New branch ruleset.** Name `main`, enforcement **Active**, target **Include default branch**. Switch on:
   - Restrict deletions
   - Block force pushes
   - Require a pull request before merging, with 0 approvals, because you work alone
   - Require status checks to pass, and add the check `all good`
3. **GitHub** → **Settings → Actions → General**: let runs from **all outside collaborators** wait for your approval, and give workflows **read** permission only.
4. **GitHub** → **Settings → Advanced Security**: switch on Dependabot alerts, secret scanning and push protection. Leave **Dependabot security updates off:** for the packages of the phone app it finds nothing that fits, fails each time, and then Render deploys nothing. Leave the *default setup* of CodeQL off, because `security.yml` does that already.

## Commands for the real server

The commands in `Backend` only use the database on this computer. In the two cases below they have to reach the real one. Open a new PowerShell window in `Backend` and type these two lines first. The second one asks for the address of the Atlas database, which you find in the settings of the host:

```powershell
$env:NODE_ENV = 'production'
$env:MONGODB_URI = Read-Host 'Address of the database'
```

- **You are locked out:** `npm.cmd run superadmin name@example.com 9876543210 "Your name"` gives the super admin a new password.
- **AI has to stop at once:** `npm.cmd run ai -- off`, and later `on`.

Close the window afterwards. It forgets both, so nothing that you try out later can reach the real records.

## Later

- **A new version of the server:** the website is new at once. Phones keep the version they have, see [A new version of the app](#a-new-version-of-the-app), so do not remove or rename what the API gives them. Afterwards run `ops\Install-Backup.ps1` once more, because backups are checked with the code of the server.
- **Going back:** start the previous version again. Make a backup before a large change, see [ops](ops/README.md#every-day).
- **AI stays free,** because Groq's free limits are shared by everyone. When they are used up, the assistant says so and works again by itself. `AI_ENABLED=off` in the settings of the host switches it off.

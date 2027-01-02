# MoneyManager

A personal money app for daily spending, bills, borrowing and reports. Amounts are in rupees and dates use India Standard Time.

## Run it

In Backend run `npm.cmd run db` once, then `npm.cmd run dev`. In another terminal inside Frontend run `npm run dev`. Nothing else may use port 5173. Open [MoneyManager](http://127.0.0.1:5173/) to sign in. See the [backend guide](../Backend/README.md) for first-time account setup. On a fresh checkout run `npm ci` in each folder first.

**For everyday use it is faster without `npm run dev`:** run `npm.cmd run build` here once, and again after each change to the code. Then only the server has to run, and the finished website is at [127.0.0.1:4080](http://127.0.0.1:4080/).

| Command | What it does |
| --- | --- |
| `npm.cmd run lint` | Checks the code style |
| `npm.cmd test` | Tests the money maths, bill dates, categories, the assistant's reading and suggestions, and theme colours |
| `npm.cmd run build` | Builds the app into `dist` |
| `npm.cmd run test:browser` | Clicks through the finished website, see below |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | Signing in and out, requests to the server, the shell and navigation, shared context, theme switching, which sheet opens, and the page that is shown when something goes wrong |
| `src/domain` | Money maths, bill schedules, categories and chart numbers. `account.js` holds the ledger of whoever is signed in, `people.js` says who may do what, `accounts.js` is what the super admin does with other accounts, `control.js` has the words of the super admin page, `overview.js` its totals and `counted.js` what is counted, `commands.js` words each change for the server, `sync.js` applies its answers. The backend and the phone app use these files too. No React here |
| `src/components` | Parts used on more than one screen: buttons, fields, sheets, rows, icons, charts, and wording that repeats |
| `src/features` | One folder for each area: home, entry, activity, plan, bills, reports, profile, settings, assistant, and `control` for the super admin |
| `src/styles` | `themes` for colours, `base` for type and movement, `components` for shared parts, `screens` for one screen each |
| `public` | Fonts with their licences, the icon, and `robots.txt`, which keeps search engines away |
| `tests` | Unit tests, with the browser checks in `tests/browser`. The made-up ledger in `tests/fixtures` is only for tests and never part of the app |

## Themes and sizes

Both themes share the same components and layout. Colours live only in `src/styles/themes`: `light.css`, `dark.css`, and `control.css` for what is different on the super admin page. To add one, name it in both files and use that name in a layout file. `npm test` fails if a theme misses a colour or if text is too faint to read.

The layout changes at 700 px (two columns) and 960 px (the side rail replaces the bottom bar), and it works from 320 px up. People who ask their device for less movement get none.

## Several accounts

`src/app/several.js` knows which accounts somebody has signed in to with this browser. A tab shows one of them, and with more than one `Picker.jsx` asks first. Going to another opens the page again, so nothing of the one before is left in it. The circle that covers the change is drawn by `index.html`.

## Two sides

`src/app/App.jsx` opens one of two apps, depending on who is signed in: `Ledger.jsx` with somebody's money, or `Control.jsx` for the super admin. Each has pages, a menu and colours of its own, so nobody mixes them up. They share the sheets about accounts, and `hooks.js` for navigation and the theme. What the server allows is in [The border](../Backend/README.md#the-border).

## Data

Everything on screen comes from the signed-in person's own records in the database, through the backend. There are no sample figures. A new account is empty until its owner adds something.

1. `index.html` asks for the ledger while the app itself is still loading, so both are ready at about the same time.
2. Every figure and chart is worked out in the browser from that one ledger. Moving between pages therefore asks the server for nothing, and a page that was opened before is kept ready.
3. A change shows at once and is sent in the background, one after the other, in order. Until it has arrived it waits in this tab, also after a reload. The app says so when there is no connection.
4. The app asks for news when it comes back to the front, when the connection comes back, and now and then while it is open. The answer holds only what changed elsewhere.
5. If another device changed the same thing first, that change stays. The app says which of yours was not saved.

The browser never stores the ledger itself. It only remembers the theme, hidden amounts and reminders.

**Profile → Backup** saves or restores a file, and can erase everything to start again. **Undo** in the message afterwards takes either back. Entries that were kept in the browser before there were accounts can be brought in there too.

**Profile → Export** asks the server for a report as PDF or Excel, see [Reports as files](../Backend/README.md#reports-as-files). A backup is something else: it is made here, without a limit, and can be restored.

**When a page breaks,** "Something went wrong" takes its place and asks what somebody did just before. A report goes to the super admin, see [Error reports](../Backend/README.md#error-reports). `src/domain/report.js` makes it, and `src/domain/reports.js` has the words for reading it. Both apps share them.

## What somebody can spend a day

`src/domain/allowance.js` works out the figure on Home, for the website, the phone app and the assistant. It is the smaller of two amounts, so it is right from any day and with any amount of money:

| Amount | How it is worked out |
| --- | --- |
| **What the limit allows** | The limit for the month, without what was spent and what unpaid bills still need, shared over the days that are left. In the month somebody starts, the days before the start take their share with them |
| **What there really is** | The cash, without unpaid bills, loans that are due and money for goals, shared over the days until payday |

- When the money decides, Home says "Your money decides, not your limit", and **How it works** shows both sums.
- Nobody has to say how much money they have. Without that, only the limit counts.
- For seven days after payday, a salary that nobody has recorded counts as on its way. It can come any day, so what is left is shown as one amount "until your salary comes" and not shared over another month.
- After 9 in the evening, or once the day is marked as checked, today does not count any more.

## The assistant

It is in `src/features/assistant`. Open it with **Ask**. The server answers from the person's own entries. [Its guide](../Backend/AI-ASSISTANT.md) lists every place where it appears, what is sent to the AI, and the limits.

Reading a sentence, suggestions, observations and looking ahead run on the device, in `src/domain/{language,describe,suggest,observe,forecast,evidence}.js`.

Category icons come from a word list in `src/domain/categories.js`, also on the device. For someone who has AI switched on, AI picks a better one.

## Putting it online

The server hands out the finished website, so it needs no host of its own. [DEPLOY.md](../DEPLOY.md) has every step. About this folder:

- **One address for both.** The sign-in cookie only works when the website and the server share an address. Do not put `dist` on a separate host.
- **Building needs the development packages.** Where `NODE_ENV=production` is already set, install with `npm ci --include=dev`.
- **The running server needs four things from here:** `dist`, `package.json`, `src/domain` and `src/components/glyphs.js`. It needs no packages from this folder.
- **There are no settings or keys here.** Everything in `dist` is public, so never add one.
- **Scripts written into `index.html` have to begin with a plain `<script>`.** The server gives each a one-time code, and browsers refuse any other.

## Browser checks

They need Playwright and the database in Docker (`npm.cmd run db` in Backend). Run `npm.cmd run build` first. Each check signs in to a real server with an account and collections of its own, which are deleted afterwards. Your own records are never touched.

~~~powershell
npm.cmd run test:browser
~~~

Add names to run only some, for example `npm.cmd run test:browser skip pay`.

| Setting | Purpose |
| --- | --- |
| `MONEY_THEME` | `light` or `dark`, to check only one theme |
| `PLAYWRIGHT_PATH` | Where Playwright is, if it is not installed here |
| `CHROME_PATH` | A browser to use instead of the installed Chrome |
| `MONEY_SECONDS` | How long a step may take before it counts as failed. 8 if it is empty. More for a slow computer |

`npm run e2e:dev` and `npm run e2e:assistant` in Backend go through the whole app, from the first account to signing out.

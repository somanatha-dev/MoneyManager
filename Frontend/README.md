# MoneyManager

A personal money app for one salary: what you can spend each day, everyday entries, bills, borrowing and reports. Amounts are in rupees and dates use India Standard Time. It opens with a made-up December 2026. Choose **Use my own numbers** to start your own ledger beside it.

## Run it

From this folder in PowerShell:

~~~powershell
npm.cmd install
npm.cmd run dev
~~~

| Command | What it does |
| --- | --- |
| `npm.cmd run lint` | Checks the code style |
| `npm.cmd test` | Tests the money maths, bill dates, categories and theme colours |
| `npm.cmd run build` | Builds the app into `dist` |
| `npm.cmd run test:browser` | Clicks through the running app, see below |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | The shell and navigation, shared context, saving, theme switching, which sheet opens |
| `src/domain` | Money maths, bill schedules, categories, chart numbers and storage. No React here |
| `src/components` | Parts used on more than one screen: buttons, fields, sheets, rows, icons, charts |
| `src/features` | One folder for each area: home, entry, activity, plan, bills, reports, profile, settings, preview |
| `src/styles` | `themes` for colours, `base` for type and movement, `components` for shared parts, `screens` for one screen each |
| `tests` | Unit tests, with the browser checks in `tests/browser` |

## Themes and sizes

Both themes share the same components and layout. Colours live only in `src/styles/themes/light.css` and `src/styles/themes/dark.css`. To add one, name it in both files and use that name in a layout file. `npm test` fails if a theme misses a colour or if text is too faint to read.

The layout changes at 700 px (two columns) and 960 px (the side rail replaces the bottom bar), and it works from 320 px up. People who ask their device for less movement get none.

## Data

Everything is saved in the browser, separately for the sample and your own ledger. Clearing site data removes both, so use **Profile → Backup** to keep a copy.

## Sample only, until there is a backend

- **Accounts, sign-in, roles and passwords.** Profile and People show how they will work. Nothing is sent or checked.
- **The assistant.** `#Preview/Home` runs on its own made-up ledger with written answers. It never reads or changes saved data, and everything in it is lost on reload.
- **Category icons.** They come from a word list in `src/domain/categories.js`, on the device.

## Browser checks

These need the app running and Playwright installed. Each check uses a fresh browser profile, so your own ledger is never touched.

~~~powershell
npm.cmd run test:browser
~~~

Add names to run only some, for example `npm.cmd run test:browser skip pay`.

| Setting | Purpose |
| --- | --- |
| `MONEY_URL` | Address of the app. The default is `http://127.0.0.1:5173/` |
| `MONEY_THEME` | `light` or `dark`, to check only one theme |
| `PLAYWRIGHT_PATH` | Where Playwright is, if it is not installed here |
| `CHROME_PATH` | A browser to use instead of the installed Chrome |

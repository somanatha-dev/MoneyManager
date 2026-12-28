# MoneyManager

A personal money app for daily spending, bills, borrowing and reports. Amounts are in rupees and dates use India Standard Time.

## Run it

In Backend start `npx nodemon server.js` or `node server.js`. In another terminal inside Frontend run `npm run dev`. Nothing else may use port 5173. Open [MoneyManager](http://127.0.0.1:5173/) to sign in or [the demo](http://127.0.0.1:5173/demo) for sample data. See the [backend guide](../Backend/README.md) for first-time account setup. On a fresh checkout run `npm ci` in each folder first.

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
| `src/domain` | Money maths, bill schedules, categories, chart numbers and storage. `commands.js` words each change for the server, `sync.js` applies its answers. The backend and the phone app use these files too. No React here |
| `src/components` | Parts used on more than one screen: buttons, fields, sheets, rows, icons, charts |
| `src/features` | One folder for each area: home, entry, activity, plan, bills, reports, profile, settings, preview |
| `src/styles` | `themes` for colours, `base` for type and movement, `components` for shared parts, `screens` for one screen each |
| `tests` | Unit tests, with the browser checks in `tests/browser` |

## Themes and sizes

Both themes share the same components and layout. Colours live only in `src/styles/themes/light.css` and `src/styles/themes/dark.css`. To add one, name it in both files and use that name in a layout file. `npm test` fails if a theme misses a colour or if text is too faint to read.

The layout changes at 700 px (two columns) and 960 px (the side rail replaces the bottom bar), and it works from 320 px up. People who ask their device for less movement get none.

## Data

The connected app uses Axios through Vite to access personal records in MongoDB. The demo stays in this browser. Use **Profile → Backup** to export or restore a ledger. Stop Vite and run `npm run dev:local` on the original host and port to access earlier browser-only data. No previous data is uploaded automatically.

## Local features

- **The assistant.** `#Preview/Home` runs on its own made-up ledger with written answers. It never reads or changes saved data, and everything in it is lost on reload.
- **Category icons.** They come from a word list in `src/domain/categories.js`, on the device.

## Browser checks

For the browser-local regression suite start `npm run dev:local` and have Playwright installed. For the connected app use `npm run e2e:dev` in Backend. Each check uses a fresh browser profile.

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

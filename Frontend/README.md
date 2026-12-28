# MoneyManager · Salary Manager

An INR personal finance ledger for salary, everyday expenses, budgets, cash flow, and borrowing. It opens to a fictional December 2026. Use **Workspace settings** or **Demo workspace** to start a separate personal ledger. Personal dates and reminders use India Standard Time.

## Run locally

From this frontend directory in PowerShell:

~~~powershell
npm.cmd install
npm.cmd run dev
~~~

Use the URL shown by Vite. To check the implementation, run:

~~~powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
~~~

## Data

Demo fixtures live in **src/domain/model.js**. Edits to the demo and personal ledger are stored under separate keys in browser local storage. This data is scoped to the browser profile and app origin. Clearing site data removes both ledgers. Nightly reminders appear in the app, with a preview available from Plan.

## Source layout

| Folder | Contents |
| --- | --- |
| `src/app` | App shell, shared context, dialog routing, theme switching |
| `src/domain` | Ledger maths, bill schedules, chart series and storage, with no React |
| `src/components` | Controls, fields, dialog, icons and entry rows shared by every screen |
| `src/features` | One folder per area: home, activity, plan, bills, reports, entry, workspace |
| `src/styles` | `themes` holds colours, `base` and `screens` hold layout, `responsive` holds breakpoints |

## Themes

Light and dark use the same components and layout. Colours live only in `src/styles/themes/light.css` and `src/styles/themes/dark.css`. To add a colour, define the token in both files and use it from a layout file. `npm test` fails if a token is missing from either theme.

## Browser checks

With the dev server running and Playwright installed, `node tests/browser.mjs` runs the ledger journeys in the light theme. Set `MONEY_THEME=dark` to repeat them in dark, `MONEY_URL` to use another address, and `PLAYWRIGHT_PATH` if Playwright is installed elsewhere.

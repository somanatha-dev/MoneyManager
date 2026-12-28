# MoneyManager for phones and tablets

The mobile version of the website in `../Frontend`: the same design, features, money maths and accounts, laid out for touch. It opens at the sign-in page. A made-up December 2026 can be tried from there without an account.

## Run it

You need Node 22 and the **Expo Go** app on your phone. Start the backend first, as [its guide](../Backend/README.md) says. Then, from this folder in PowerShell:

~~~powershell
npm.cmd install
npm.cmd start
~~~

Scan the code in the terminal with Expo Go (Android) or the Camera app (iPhone). The phone and the computer must be on the same Wi-Fi. The phone reaches the backend through this same address, so nothing else has to be set up or opened.

`npm.cmd start` runs the app with all its checks on, which makes it slower than the real one. To judge how smooth it is, stop it and run this instead:

~~~powershell
npm.cmd run fast
~~~

| Command | What it does |
| --- | --- |
| `npm.cmd run fast` | Runs the app at the speed of a finished app, without the checks |
| `npm.cmd run typecheck` | Checks the types |
| `npm.cmd run lint` | Checks the code style |
| `npm.cmd test` | Tests the shared files, accounts, saving without a connection, backup, reminders, assistant and colours, draws every screen with iPhone and Android parts, and presses the buttons |
| `npm.cmd run web` | Opens the app in a browser, for a quick look |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | One file for each screen address (Expo Router). They only point to a screen in `features` |
| `src/features` | One folder for each area: home, entry, activity, plan, bills, reports, profile, settings, preview |
| `src/components` | Parts used on more than one screen: buttons, fields, sheets, cards, pickers, charts |
| `src/shell` | What surrounds every screen: the bottom bar or side rail, sheets and messages |
| `src/state` | The signed-in account and its waiting changes, the ledger in use, preferences, open sheets, and what each screen can read and change |
| `src/domain` | Money maths, bill schedules, categories and storage. No React here |
| `src/lib` | Requests to the backend, and phone features: safe storage, backup files, reminders, vibration, swipes |
| `src/theme` | Colours for both themes, type, movement and screen sizes |
| `tests` | All tests |

## Shared with the website

`src/domain/*.js`, `src/components/glyphs.js` and `src/features/preview/{answers,insights,sample}.js` are exact copies of the website's files. Both apps therefore show the same figures, save the same data and can use one backend. Change these files in `Frontend` first, then copy them here. `npm test` fails if a copy differs. Do not run a formatter over the copies.

## Themes and sizes

Colours live only in `src/theme/palette.ts`. The app follows the phone's light or dark setting until one is chosen in Profile. `npm test` fails if a theme misses a colour or if text is too faint to read.

Screens have one column on phones, two from 700 points, and a side rail from 960. They work from 320 points up, upright or on their side. People who ask their phone for less movement get none.

## Keeping it quick

- Every button is `Press`. The phone itself moves it under the finger, so it answers even while the app is drawing.
- Move between screens only with `src/lib/navigate.ts`, and open sheets with `open()` from `useApp()`. Both ignore the second half of a double tap.
- A form reads what was typed last when it saves, not what is on the screen.
- `npm.cmd run lint` fails on code that React cannot speed up by itself.

## Data

The phone keeps a copy of the signed-in person's ledger, so the app opens at once and works without a connection.

1. A change shows at once. It is stored on the phone and sent in the background, one after the other, in order.
2. Without a connection the changes wait, also after closing the app. Home shows how many.
3. The app asks for news when it opens or comes back to the front. The answer holds only what changed elsewhere.
4. If another device changed the same thing first, that change stays. The app says which of yours was not saved.

The key of the session is in the phone's encrypted storage. The password is never stored. Signing out removes the ledger from the phone, and warns first if something was not sent yet.

`src/state/account.ts` does all of this. `src/lib/api.ts` is the only file that talks to the backend. Screens only use `useApp()`.

These stay on the phone and are never sent:

- **The sample**, and a ledger that was started on the phone before there were accounts. After signing in, **Profile → Backup** can bring such a ledger into the account.
- **The assistant.** It runs on its own made-up ledger with written answers. Everything in it is lost when you leave.
- **Theme, hidden amounts, and whether this phone sends a notification** for the nightly review. The phone sends it by itself. The time of the review belongs to the account.

## Addresses

| Setting | Purpose |
| --- | --- |
| `BACKEND_URL` | While developing: where the backend is, seen from this computer. The default is `http://127.0.0.1:4080` |
| `EXPO_PUBLIC_API_URL` | For a finished app: the `https` address of the backend. It becomes part of the app, so never put a secret in a setting whose name starts with `EXPO_PUBLIC_` |

## Before publishing to a store

Build with `EXPO_PUBLIC_API_URL` set. Add `android.package` and `ios.bundleIdentifier` to `app.json`. They cannot be changed after the first release. Keep `slug` as it is: Expo Go stores your saved data under that name.

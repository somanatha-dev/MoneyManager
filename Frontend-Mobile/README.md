# MoneyManager for phones and tablets

The mobile version of the website in `../Frontend`: the same design, features, money maths and accounts, laid out for touch. It opens at the sign-in page. Everything on screen comes from the signed-in person's own records. There are no sample figures.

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
| `npm.cmd test` | Tests the shared files, accounts, saving without a connection, backup, reminders, app lock, assistant and colours, draws every screen with iPhone and Android parts, and presses the buttons |
| `npm.cmd run web` | Opens the app in a browser, for a quick look. If it hangs while starting, run `$env:CI=1` first. It then does not reload by itself after a change |

## Build it for other people

[Putting MoneyManager online](../DEPLOY.md) has every step. `app.json` holds the name, version, icons and permissions, `eas.json` the kinds of build, and `src/lib/address.json` the server's address. `native.json` remembers the native part of each version, so that a [small fix](../DEPLOY.md#small-fixes) never reaches an app it does not fit. `../.easignore` keeps everything else on this computer.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app` | One file for each screen address (Expo Router). They only point to a screen in `features` |
| `src/features` | One folder for each area: home, entry, activity, plan, bills, reports, profile, settings, assistant, and `control` for the super admin |
| `src/components` | Parts used on more than one screen: buttons, fields, sheets, cards, pickers, charts, and wording that repeats |
| `src/shell` | What surrounds every screen: the bottom bar or side rail, sheets and messages |
| `src/state` | The signed-in account and its waiting changes, the ledger in use, preferences, open sheets, and what each screen can read and change |
| `src/domain` | Money maths, bill schedules, categories and storage. No React here |
| `src/lib` | Requests to the backend, and phone features: safe storage, backup files, reminders, vibration, swipes |
| `src/theme` | Colours for both themes, type, movement and screen sizes |
| `tests` | All tests |

## Shared with the website

`src/domain/*.js`, `src/components/glyphs.js`, `src/features/assistant/{useAssistant,useInsights,words}.js` and `tests/fixtures/ledger.js` are exact copies of the website's files. Both apps therefore show the same figures, save the same data and can use one backend. Change these files in `Frontend` first, then copy them here. `npm test` fails if a copy differs. Do not run a formatter over the copies.

## Themes and sizes

Colours live only in `src/theme/palette.ts`: `palette`, and `slate` for the super admin page. The app is light until somebody chooses dark, or the same as the phone, in Profile. `npm test` fails if a theme misses a colour or if text is too faint to read.

Screens have one column on phones, two from 700 points, and a side rail from 960. They work from 320 points up, upright or on their side. People who ask their phone for less movement get none.

## Several accounts

`src/state/account.ts` holds the accounts of this phone. One is open, or none while the circles are on screen (`src/features/accounts`). Everything else asks `account`, which is always the open one, and never has to know that there are others. From one to another, the circle of the next one moves to the middle and covers everything. Then the sheets and the chat of the one before go, and the first page is drawn. The circle stays for a second, so that it can be seen what happens, and longer only if that page is not there yet. `moves` has the times. The copies of the others are read ahead, while the circles are on screen. What an account could not send goes out later with its own key, also while another is open.

## Two sides

The super admin has no money and opens other pages: `src/app/control`. `src/app/_layout.tsx` lets nobody reach the pages of the other side, not even with an old link. `control` in `useApp()` says which side is open.

## What comes and goes

Cards come into place with `Enter`, and whatever lies over the pages fades with `Over`. Both are ordinary views that already have their final look. `entering`, `exiting` and `layout` of Reanimated are not used, and the linter refuses them: they keep views outside of React, and when all pages changed at once, as between two accounts, Android lost cards or stopped.

## Keeping it quick

- Every button is `Press`. The phone itself moves it under the finger, so it answers even while the app is drawing.
- Move between screens only with `src/lib/navigate.ts`, and open sheets with `open()` from `useApp()`. Both ignore the second half of a double tap.
- A page is drawn ahead of time, and one that is out of sight takes in changes later. See `src/shell/appScreen.tsx`.
- Every page starts over for the next account, and while nobody is open there are no pages at all.
- A form reads what was typed last when it saves, not what is on the screen.
- `npm.cmd run lint` fails on code that React cannot speed up by itself.

## Data

The phone keeps a copy of the signed-in person's ledger, so the app opens at once and works without a connection.

1. A change shows at once. It is stored on the phone and sent in the background, one after the other, in order.
2. Without a connection the changes wait, also after closing the app. Home shows how many. They are sent as soon as the phone is connected again.
3. The app asks for news when it opens or comes back to the front. The answer holds only what changed elsewhere.
4. If another device changed the same thing first, that change stays. The app says which of yours was not saved.

**The app lock** is off until somebody wants it: **Profile → App lock**. It has a password of its own, with or without the fingerprint, only for opening the app on this phone. The rules are in `src/state/lock.ts`. The page lies over everything and leaves what is open below as it was. A window of the phone that the app opens itself, such as the one for sharing a file, belongs into `lock.outside()`, or coming back from it would lock the app.

The key of the session is in the phone's encrypted storage. The password is never stored. Signing out removes the ledger from the phone, and warns first if something was not sent yet. When the super admin ends the access, or someone signs out everywhere because a phone is lost, the ledger also goes from that phone as soon as it is online, together with any backup file that was made there to be shared. Only changes that were never sent stay, for the same person.

**A new account is empty.** Home then shows three first steps. **Profile → Backup** saves or restores a file, and can erase everything to start again. **Undo** in the message afterwards takes either back.

**The assistant** needs a connection. Open it with **Ask**. The server answers from the person's own entries, and nothing of a chat is stored on the phone. Describing entries, suggestions, observations and goals also work without a connection. [Its guide](../Backend/AI-ASSISTANT.md) has the details.

`src/domain/account.js` does all of this, for the website too. `src/lib/api.ts` is the only file that talks to the backend. Screens only use `useApp()`.

**Profile → Export** asks the server for a report as PDF or Excel, and gives it to the share sheet of the phone. The file is deleted here with the next one, and when somebody signs out. See [Reports as files](../Backend/README.md#reports-as-files).

**A new phone may need a code** from an email after the password, see [Codes at sign-in](../Backend/README.md#codes-at-sign-in). `signInForms.tsx` has the steps, and `src/lib/device.ts` the key that makes this phone a known one.

**When something breaks,** a report is written to the phone first and sent as soon as possible, at the latest the next time the app is open, because an app that closes cannot send anything. `src/state/reporter.ts` listens for mistakes, and `src/shell/Crash.tsx` is the page that asks what happened. What a report may say is in `src/domain/report.js`, see [Error reports](../Backend/README.md#error-reports).

These stay on the phone and are never sent:

- **A ledger that was started on the phone before there were accounts.** **Profile → Backup** can bring it into the account.
- **Theme, hidden amounts, and whether this phone sends a notification** for the nightly review. The phone sends it by itself. The time of the review belongs to the account.

## New versions

The app says in every request which version and build it is, and asks the server once a day whether there is a newer one. Then a card on Home offers it. If this build is too old, a page takes the place of the app, but only after everything that waited was sent, and not without a connection. [A new version of the app](../DEPLOY.md#a-new-version-of-the-app) has the settings. The code is in `src/lib/version.ts`, `src/state/release.ts` and `src/shell/UpdateNeeded.tsx`.

**Small fixes** come without a new app. The phone looks for one at each start, and once an hour while the app is open, and uses it from the next start on (`src/state/fixes.ts`). [Small fixes](../DEPLOY.md#small-fixes) says how to send one. **Profile → This app** shows what is running.

Expo Go has a build number of its own, so there the app never asks. To see it while developing, tell the backend about a new version in `Backend/.env` and pretend to have an old one:

~~~powershell
$env:EXPO_PUBLIC_PRETEND_BUILD = '1'
npm.cmd start
~~~

## Addresses

| Setting | Purpose |
| --- | --- |
| `BACKEND_URL` | While developing: where the backend is, seen from this computer. The default is `http://127.0.0.1:4080` |
| `EXPO_PUBLIC_PRETEND_BUILD` | Only while developing: the build this app pretends to be, see above. A finished app ignores it |

An app that was loaded from this computer, with `start` or with `fast`, always uses the backend on this computer, whatever is set. Only a finished app knows the real one, see `src/lib/server.ts`. If that is not running, the app says that it is not connected. That backend uses the database in Docker on this computer, never the real records, so you need an account there too. [Its guide](../Backend/README.md#run-it) says how to make one.

## Before publishing to a store

Add `ios.bundleIdentifier` to `app.json` for an iPhone. Like `android.package`, it cannot be changed after the first release. Keep `slug`, `owner` and `projectId` as they are: the key that signs the app and the data in Expo Go belong to them.

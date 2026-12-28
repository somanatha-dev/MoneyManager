# AI preview · design record and review

## Before implementation

Verified Desktop MoneyManager/Frontend, React 19 / Vite 8 / npm lock v3 at 127.0.0.1:5173. No Git metadata or applicable AGENTS here. Using SHA-256 baseline and targeted edits. Both current themes share geometry. The older UI direction and redesign notes are background only. The first-visit banner already competes with the chart on phones. Returning Home has room under the graph, none for a new card above it. The workspace menu is the stable launch point. Both themes captured at 1440×900, 1280×800 and 390×844 in disposable Chrome profiles. Lint, 29 tests, 23 browser journeys and build passed. No type script configured.

Baseline routes use a top bar or Home / Activity / Add / Plan / Reports, with Bills under Plan. Lunch takes Add → amount → Dining → Save (optional note). Electricity takes Add bill → Electricity → due date, interval, estimate → Save schedule. Reports → Spending → day bar shows contributing entries → entry opens details. Keep all three paths.

## Evidence and trade-offs

| Primary source | Observation | Decision |
|---|---|---|
| [Monarch](https://help.monarch.com/hc/en-us/articles/16116906962452-About-Goldi-Monarch-s-AI-Assistant) | Desktop introduction puts examples above a bottom composer. Phone conversation pairs a direct answer with one compact visual. Documentation describes approval before edits. | Keep preview and explicit review. Skip the introductory cards and mandatory start action. |
| [Lunch Money](https://lunchmoney.app/) · [recurring](https://support.lunchmoney.app/finances/recurring-items/creating-recurring-items) | Desktop pairs grouped spending with a right-hand review queue. Documentation shows suggested items with rejection and creating from a transaction. | Keep evidence and rejection next to Bills. A third dashboard column would squeeze the ledger. |
| [YNAB web](https://www.ynab.com/whats-new/spending-breakdown-reflecting-on-web) | Period and category controls precede a labelled category chart with a total. | Keep filters with replies, reuse existing bars and entry rows instead of duplicating a donut. |
| [Copilot](https://help.copilot.money/en/articles/3971270-creating-name-rules) | Documentation separates correcting one transaction from a name rule. | Explicit opt-in for specific terms. Broad matches risk breaking future Amazon choices. |
| [ChatGPT](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt) | Help documents searching existing conversations by words in the workspace. | One searchable history dialog. One more tap, but no permanent rail. |
| [Claude](https://support.claude.com/en/articles/8230524-delete-or-rename-a-conversation) | Web help describes hover actions and a deletion confirmation. | Keep confirmation, expose actions without hover for keyboard and touch. |
| [Linear Peek](https://linear.app/changelog/2019-09-23-improved-peek) | Desktop overlay preserves the focused issue in a list. Space toggles the view. | Reuse native dialogs and Escape. Keep Space for typing. |

## Placement decisions

Home A, an inline row below the source, keeps the wide chart and first phone bill intact. Home B, a strip above balances, would bring the observation forward but displace Today on phones and compete with first visit on laptops. Choose A with a labelled Ask shortcut. Chat A, a full page with a bounded reading column and history on demand, supports long tables, keyboard entry and normal phone scrolling. Chat B, a split pane on laptop or large bottom sheet on phone, keeps the source visible but takes up a third of the chart or competes with the keyboard. Choose A, preserving the source while away. Keep Add and navigation. History costs one tap. No new sidebar.

```
                     Desktop                                Phone
Home      [month                    Ask]             [month   preview]
          [budget | cash] [bill, today]              [budget / cash]
          [pace + explain][entries]                  [bill / today / pace]
Chat      [back  Ask your finances   history +]       [back | history | +]
                [context x / reply / rows]           [context x / reply]
                [question           send]            [question | send]
Entry     [ledger] [description → editable rows]     [review / rows]
                   [totals | confirm]                [totals / confirm]
Bill      [source] [repeats / evidence / edit]       [evidence / cadence]
                   [due dates | save schedule]       [due dates / save]
```

| Trigger | Placement and interaction | Confirmation, fallback and return | Reuse under src |
|---|---|---|---|
| Workspace → AI preview | Separate sample shell, preview menu for setup and reset | Skip or manual plan, exit to original workspace | app/App.jsx, features/workspace/settings.jsx |
| Home trend or Activity filters | Source action to same Ask page with removable selection | Inspect rows, dismiss, Back to same view | features/home/Home.jsx, features/activity/Activity.jsx |
| Reports | Selection explanation and monthly review | Row dialog or change period and return | features/reports/ReportBoard.jsx, components/entries.jsx |
| Add | Inline optional description, note suggestion and correction | Original save, review batch or cancel to draft | features/entry/Entry.jsx, components/Dialog.jsx |
| Plan and chat | Budget, goal, purchase and setup review | Edit, confirm in sample or cancel | features/plan/Plan.jsx, domain/model.js |
| Bills | Sentence, detected repeats and linked payments | Check dates in existing editor, skip or dismiss | features/bills/BillForms.jsx, domain/bills.js |
| Ask and history | Dedicated page, drafts, stop and retry | Confirm proposals, confirm deletion, back to source | app/context.js, components/controls.jsx |

Use 27 Dec 2026, 21:30 IST. A separate in-memory context owns every sample operation. Refresh starts a fresh preview. No prompts or user data in history state. No inference, network service or real integration.


## Review the implementation

Run `npm run dev` in this frontend or use [the running preview](http://127.0.0.1:5173/#Preview/Home). From either workspace open its menu → AI preview. Open **AI preview · Sample data** to change options, clear history or choose a scenario → Reset preview → Confirm reset. **Exit** returns to the original workspace. Changes survive in-app navigation only. Use fictional details.

The launch link is the only visible addition outside preview. Inside it, the slim sticky strip keeps sample status, settings, Ask and Exit available. The phone says Ask with a full accessible name. The phone Home header and chart use a little less vertical space to retain the next bill and Add. The observation and explanation sit after the graph. Describe entries and Describe bills live in their existing sheets. Repeats sit above Bills. Plan, Activity and Reports have local actions. The original Home, entry and bills editors share the same theme tokens and controls. Lunch still takes Add → amount → category → Save. The manual electricity and report paths above are unchanged.

The fictional December scenario extends the stock demo. An October refund offsets a fruit purchase, and a November purchase is split to demonstrate three similar payments without changing monthly totals. A pinned Lunch category and two other categories support quick entry. Try Tight budget, Overdue, No budget or Start empty for alternative observations or missing data. For the three-bill sentence, start with No schedules. The default already has those bills and requires a decision on each replacement. Record an electricity payment of ₹1,346 to inspect the ₹146 difference. Only actual payments affect spending. The laptop preview assumes no interest or previous savings. Its progress starts at zero. No automatic saving occurs.

### Boundaries and recovery

- `src/app/App.jsx` keeps the real ledger and sample controllers mutually exclusive. `src/features/preview/Preview.jsx` supplies the same shell with new in-memory handlers. Only display preferences are read. Sample changes, confirmations, rules, notes and chat never use the ledger writer. History state carries route and stack metadata only. Hide or Alt+H conceals the whole sample including drafts, removes open sheets and interrupts streaming. Reveal is explicit. Leaving, resetting or refreshing discards all sample state. A fresh sample is intentional after reload.
- In `src/features/preview`, `sample.js` supplies the clock, fixtures, integer-paise calculations, parsing and local matching. `answers.js` selects a scripted response. `useChats.js` owns per-conversation drafts, context, cancellation, retry and progressive display. A turn stores input, context, topic and status. Answers carry plain text and optional source, linked metrics, category groups, bill references, follow-ups, topic, action, error or proposal. A turn validates text and numeric metrics before display. Try “Simulate error”, then Retry for a monthly review. Unsupported questions suggest examples.
- `Chat.jsx` renders those structures. `Surfaces.jsx` supplies contextual controls and evidence. `Proposals.jsx` shares editing across chat and pages. Draft → review → edit or cancel → validate → confirm once in sample, with errors retained for correction. Cancel before confirmation leaves the ledger alone. Undo restores the previous sample. Manual saving uses the existing validators. The simulation only recognises supported English phrases. Check the parsed fields. No model, account access, training, provider code or remote execution. A future approved service would need a separate privacy and authorization design, response validation and explicit review before any ledger write.

### Later work

| Entry and status | Preview, control and recovery | Future dependency |
|---|---|---|
| Add → Describe entries → sample transcript | Edit English text or type manually, then review rows | Consent and transcription service |
| Same menu → Market receipt | Check merchant, line amounts, date, total and duplicates. Edit or cancel | Consented capture and extraction |
| Same menu → Statement | Edit or exclude sample rows, correct validation errors, check matches | Secure parsing and reconciliation |
| Plan → Before payday is a conditional estimate | Adjust cost and savings. Show unknown bills separately. Later add uncertainty ranges or fall back to known obligations | Reliable forecast inputs and coverage |
| Bills → Review repeat works for the sample | Inspect three charges, edit, dismiss or mark nonrecurring. Later handle subscription price changes and uncertain matches | Longer payment history and explicit rules |
| Add bill → repeat | Existing custom month intervals cover six and twelve months. Check dates in the editor. Weekly is unsupported. Later preview the next three dates and allow changing the anchor before saving | Separate calendar engine change for non-month intervals |
| Future review digest | Group reminders by date. Open sources, snooze, mute or return to manual review | Consent, delivery preferences and deduplication |
| Future Home personalisation | Preview proposed positions, apply selectively, reset or keep current order | Explicit opt-in and versioned layout settings |

### Verification

- No Git metadata in this checkout. Checked source, public and test file hashes against the initial inventory. Nine existing UI files changed. Added the isolated preview directory, two test files and this note. No changes to financial model, storage, backend, package manifest or lockfile.
- `npm run lint`, `npm test` (39 passing, including 10 new), `npm run build` passed. Vite emitted separate preview JS and CSS. No configured type-check command. Existing `node tests/browser.mjs` passed 23 journeys in each theme. `node tests/preview.browser.mjs` passed 10 new journeys. Use a running Vite server, test-only Playwright and Chrome. The scripts accept PLAYWRIGHT_PATH and CHROME_PATH.
- Disposable Chrome profiles verified seeded personal and demo storage, reload, exit, blocked storage, retry, double submission, history and draft isolation, follow-ups, manual and batch entry, preferences, bill linking, duplicate prevention, source focus, Undo and privacy. External requests were blocked in the preview harness. A security product attempted to inject its own script on reload. The network check separates blocked host injection from app-initiated requests. No AI calls observed.
- [Visual review gallery](file:///C:/Users/soman/.codex/visualizations/2026/12/27/01a2b71d-9c18-7de1-b9af-fb1e1ecbfc9d/ai-ux/review.html) includes matching normal and preview flows. Compared 138 normal views from 23 states × 3 sizes × 2 themes. 126 matched pixel for pixel including every returning Home and Bills. Six settings views show the new link. The remaining differences were first-frame rendering, sheet position and row highlights. The preview was inspected at 320, 360, 390, 768, 1024, 1280, 1440 and 1920 px including 125% phone text. Refinements fixed wrapped amounts, sticky Save overlap, phone Send clearance and returning from observations.
- Twenty axe scans across phone light and desktop dark reported no violations of the selected WCAG 2.0/2.1 A and AA rules. Checked keyboard navigation, focus, reduced motion, long threads, masked text and accessible names, plus a simulated reduced visual viewport. Physical phone keyboards, assistive technology, non-Chromium browsers and human usability remain unverified.

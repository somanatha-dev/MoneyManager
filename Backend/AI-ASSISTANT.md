# The assistant

How the assistant works, what it may do, what leaves the server, and how to switch it off. For running the server see the [backend guide](README.md).

## In short

- **Two kinds of answer.** Everyday questions, such as "How much did I spend on food?", are answered by fixed rules, at once and without AI. Open questions, such as "How can I spend less on eating out?", are answered by AI. Without AI the chat says that it cannot answer them.
- **The server does the maths, never the AI.** AI gets a list of figures the server worked out from the person's own entries. It says which figure belongs in a sentence, or which two to add, subtract, multiply or divide. The server does the sum, fills in the amount and shows how it came about.
- **AI does seven jobs**, only for people who switched it on: answering open questions, finding insights in a report, writing the words of [a report as a file](README.md#reports-as-files), adding a few sentences to an answer, choosing a category, choosing an icon, and reading a sentence that the rules could not.
- **It says when AI was used, and only then.** "Answered with AI", "Explained with AI", "Suggested by AI" and "Icon picked by AI" are shown for nothing else. The chat shows "AI on", "AI off" or "Without AI" beside its title.
- **It works by itself too.** Insights appear on Home and in Reports, and a new category gets its icon, without a tap. Each person can switch that off.
- **It remembers today's talk.** The last five questions and answers of the day go along with every new question. Each day starts empty.
- **It costs nothing.** Only Groq's Free plan is used. When a limit is reached, the chat says in plain words when to try again, and everything that needs no AI goes on.
- **It never saves anything by itself.** It prepares a form. The person checks it and saves it.

## Switching AI on

**A key alone does not switch it on.** Without all of these steps nothing is sent to Groq, and the assistant only answers everyday questions. Until then the chat shows "Without AI", and the super admin sees in the super admin page, under **Health**, which step is missing.

1. In Groq, delete any key that was ever visible to somebody else and make a new one.
2. In Groq, check that the organisation is on the **Free** plan and that no payment card is saved.
3. Put this into `Backend/.env`, then restart the server:

~~~
GROQ_API_KEY=            the new key
AI_PRIMARY_MODEL=openai/gpt-oss-120b
AI_BACKGROUND_MODEL=openai/gpt-oss-20b
AI_KEY_REPLACED=yes
AI_FREE_PLAN_CONFIRMED=yes
~~~

4. Run `npm.cmd run ai -- status` in the `Backend` folder. It should say `Ready.` This sends nothing to Groq.
5. If you like, run `npm.cmd run ai -- check`. It sends one tiny made-up question to each model, says how long each took, and uses two requests of today's limit.
6. Each person switches on **Profile → Assistant → Use AI** for themselves, after reading what is sent. When that text changes, everybody is asked again.

| Command | What it does |
| --- | --- |
| `npm.cmd run ai -- status` | Whether AI is ready, why not, and how much of today's allowance is used |
| `npm.cmd run ai -- off` | Stops everything that goes to Groq at once, without a restart |
| `npm.cmd run ai -- on` | Allows it again |
| `npm.cmd run ai -- check` | Asks each model one tiny question |

These commands use the database on this computer. For the real server, see [Commands for the real server](../DEPLOY.md#commands-for-the-real-server). They only touch the one document that counts AI use.

## Two models, and how fast they have to be

Groq counts each model by itself, so using both doubles what is free. The larger one (120B) writes better, the smaller one (20B) is quicker.

| Job | Asked first | The other one is asked | Longest wait |
| --- | --- | --- | --- |
| Open questions, explanations, insights | 120B | after 5 seconds, or at once when the first one fails, has no room left or gives an answer that cannot be used | 9 seconds |
| Icons and categories | 20B | after 2.2 seconds, or at once for the same reasons | 4.5 seconds |
| Reading a sentence with entries or bills | 20B | as for open questions | 9 seconds |

The first good answer is shown and the other request is stopped. A model that was too slow rests for half a minute, so the next question goes straight to the other one.

On 29 December 2026 each model was asked once with made-up data. 20B chose a fitting icon in 0.8 seconds. 120B replied in 1.4 seconds, but had mixed up its own sums, so the answer could not be shown. Since then each sum has a name, 120B thinks a little longer about open questions, and an answer that cannot be used goes to the other model. The real models have not been asked again after that.

## What it remembers

The last five questions of today with their answers, oldest first, so that "and if I halve that?" is understood. They come from the chats in `turns`, across all chats of that person and ledger, and are looked up for each question. Tomorrow nothing of today is sent any more. A deleted chat is forgotten at once. For someone who does not save chats, they are only kept in the memory of the server until the day is over or it restarts. Descriptions of entries and names of people are taken out, as below.

**Why no vector database.** It finds the few pieces that fit a question among thousands. Here there are five, and all five go along, so there is nothing to search for. A separate service would add a request to every question, could miss the answer from a moment ago, and would be one more company that receives the words. It becomes useful if AI should one day remember months of chats. `memory.js` is the only file that would change.

**Why five.** Together they take up to about 700 tokens of a request. Ten would leave room for fewer questions in a minute, and rarely help. The number is `most` in `memory.js`.

## Limits

These are Groq's own, for everyone together and for each model. How much one person gets, and a switch for everybody, is for the super admin to say, see [Switches and limits](README.md#switches-and-limits). Groq's are counted in the database, so a restart or a second server does not start over. Room is taken before a request is sent, and what was not used is given back.

| Setting | Default for each model | What it limits |
| --- | --- | --- |
| `AI_CALLS_PER_MINUTE` | 10 | Requests in a minute |
| `AI_CALLS_PER_DAY` | 100 | Requests in 24 hours |
| `AI_TOKENS_PER_MINUTE` | 8,000 | Tokens in a minute |
| `AI_TOKENS_PER_DAY` | 200,000 | Tokens in 24 hours |
| `AI_AUTOMATIC_PER_DAY` | 60, both models | What the app asks by itself. It also stops once half of a model's day is used, so there is always room for a question |

A setting can lower a limit. A number above Groq's is ignored. Groq can change its limits, so compare them with your account now and then.

- An open question takes roughly 2,000 to 2,500 tokens, an icon about 800. Both models together therefore manage about six open questions in a minute, and about 150 in a day, for all people together.
- **When a limit is reached**, the chat answers "The AI limit for this minute is reached. Please try again in a minute." or "Today’s AI limit is reached. Please try again tomorrow." with questions the app can still answer from the entries. That only happens when neither model has room.
- No model is asked twice about the same thing. After a refusal it rests for as long as Groq says. After a rejected key everything rests for an hour.
- If an answer shows signs of a paid plan, everything stops.
- The same question about the same figures is not sent twice within six hours.
- Insights are looked for when Home or Reports is open, once for both, and again after entries changed, at most every 15 minutes. An icon or category is asked for once somebody has stopped typing for a moment, once for both. Signing in, refreshing and opening other pages send nothing.

## What is sent, and what is not

| Job | Model | Sent to Groq |
| --- | --- | --- |
| Answer an open question | 120B | The question, the summary described below, and today's last five questions with their answers |
| Find insights | 120B | The summary of that period |
| Write the words of an exported report | 120B | The summary of that period, and for up to a year what was spent and kept in each month |
| Explain an answer | 120B | The question and a handful of totals in whole rupees, each with its name, such as a category. A total named after a lender is left out |
| Suggest a category and an icon | 20B | The words that were typed and the names of the categories |
| Read a sentence with entries or bills | 20B | The sentence, and for entries the names of the categories |

**The summary** has about 45 totals in whole rupees: earned, spent, kept, invested and owed, the largest categories with their names and how often they were used, usual days, bills and loans due before payday, cash, the monthly limit, and savings goals with their names. A line that contains the name of a person is left out.

**Taken out first:** the person's own name, the names of people they borrowed from, email addresses, UPI ids, phone, card and account numbers, bank codes and links. **Not recognised:** any other name that someone types, such as a friend's. The app says so before AI is switched on.

**Never sent:** lists of entries, account details, ids, and anything of another person.

**What comes back is checked.** It must have the exact form that was asked for. A sentence is dropped if it contains a number of its own, a figure that belongs to something else, the wrong direction or time, a link, or advice on investing. "The most expensive", "the cheapest" and "most of it" also have to be true, in the chat, the insights, the explanations and the reports: every figure knows its place among those of its kind, and `src/assistant/ranks.js` compares the sentence with it. "The second largest", "one of the largest", "the largest after rent" and "the largest everyday cost" are understood too. A sentence that starts with "It" goes together with the one before. If nothing is left, the chat says so instead of showing it. Amounts in a sentence are filled in by the server. Notes and questions are treated as data, so an instruction inside a note does nothing.

## What is stored

| Collection | One document is | Kept |
| --- | --- | --- |
| `conversations` | One chat: its title and what it is about. No entries, no totals | Until it is deleted |
| `turns` | One question and its answer, with the rule that finds its entries | With its chat. If chats are not saved: only an id and a state, for a day |
| `proposals` | A prepared change. It can be saved once, for a day | With its chat, or for a day |
| `dismissals` | An observation somebody does not want to see again | Until undone |
| `goals`, `hints` | Savings goals and remembered categories. They are part of the ledger and of its backup | Until deleted |
| `aibudget` | One document that counts requests. Numbers only | The last 24 hours |

The choices under **Profile → Assistant** are in `users.assistant`. Chats belong to one person and one ledger. Nobody else can read them, not even the super admin. After restoring a backup the chats start empty, and undoing the restore brings them back.

## Switching it off, and going back

- **One person:** Profile → Assistant. This hides chats, suggestions and observations. Nothing is deleted.
- **AI for everybody:** `AI_ENABLED=off` in the settings of the host, which starts the server again, or `npm.cmd run ai -- off` [for the real server](../DEPLOY.md#commands-for-the-real-server). Answers, goals and all forms stay.
- **Going back to the version before:** everything was added, nothing was changed or moved, so there is no migration and entries, bills, loans and plans need nothing. The version before does not know goals and remembered categories. Export a backup first, because backups made there do not contain them. `conversations`, `turns`, `proposals`, `dismissals` and `aibudget` can be dropped without losing any money data.

## Every place where it appears

Where the two apps differ, the website's file comes first and the phone's second. Folders: `Frontend/src/features` and `Frontend-Mobile/src/features`. In the last column, **B** is `Backend/src/assistant/*.test.js`, **G** `Backend/src/ai/groq.test.js`, **W** the connected website journey (`npm run e2e:assistant`), **U** `Frontend/tests/assistant.test.js`, and **P** the phone tests `connected` and `apply`.

"Local" means worked out by rules, on the device or on this server. Everything in this table works.

| Where | What it is for | What happens | Request | Local or AI | Without AI | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| **Ask** in the top bar, `assistant/ChatPage`, `AskPage` | Ask about your money in your own words | Answer with figures, chart, entries, follow-ups. Keeps the subject after a reload | `POST /assistant/turns` | Local for everyday questions. 120B for all others | Open questions: says that they need AI. A question that the rules may have misread: says so below the answer | B W P |
| "Ask AI instead" below an answer, `assistant/Chat` | Get another view of an everyday question | The question is asked again below, and answered by AI | `POST /assistant/turns` with `ai: true` | 120B | Not shown | B W P |
| "AI on", "AI off", "Without AI" beside the title, `assistant/ai` | Know whether AI answers | Opens the settings | None | Local | Shown | W P |
| AI insights on Reports, `assistant/ai`, `useInsights.js` | Notice what the charts do not say | Up to four: what goes well, what to watch, ideas. They come by themselves, and stay on the screen until there are newer ones. "Look again" asks at once | `POST /assistant/insights` | 120B | Says that it needs AI | B W P |
| "Explained with AI" below an answer, `assistant/Answer` | Say what stands out | Comes after the figures and is labelled | `POST /assistant/turns/{id}/explanation` | 120B | The figures stay, one line says why | B G W P |
| Pieces above the question, `assistant/Chat` | See and change what the chat is about | Each can be taken off | With the next question | Local | Same | B W |
| Stop, Try again, `assistant/useAssistant.js` | Get out of a slow answer | Nothing arrives late | Request is cancelled | Local | Same | B W P |
| See the entries, `assistant/Evidence` | Check an answer | The same entries, sum and count, and the way to Activity | None | Local | Same | B U W |
| Copy, Useful, Not useful, `assistant/Answer` | Keep or rate an answer | Rating is stored with the answer. It trains nothing | `PUT /assistant/turns/{id}/feedback` | Local | Same | B |
| History, `assistant/History`, `Chats` | Find an old chat | Open, search, rename, delete one or all. Empty: says how it starts | `/assistant/conversations…` | Local | Same | B W |
| Ask card on Home (website), `home/AskCard` | Start with a useful question | Questions fit the person's own month. With AI they are open questions | Opens the chat | Local | Everyday questions | W |
| "AI noticed" on Home, `assistant/ai`, `home/Home` | See it without looking for it | The first two insights of this month. The same request as in Reports | `POST /assistant/insights` | 120B | Not shown | W P |
| Observation on Home, `assistant/tools` | Notice what matters | At most one: money short before payday, pace, a larger bill, a changed category, a repeat. With reason, dismiss, undo | `PUT, DELETE /assistant/dismissals/{key}` | Local | Same. Without one, the usual sentence | B U W |
| Describe entries, `assistant/Describe`, `forms/EntriesForm` | Add several things at once | Editable rows, total, doubles marked, a bill can be paid by a row. All are saved or none | `POST /entries/batch` | Local. 20B on "Read it with AI" | Same rows from the rules | B U W P |
| Category while typing, `assistant/tools`, `entry/CategoryField`, `CategorySheet` | Find a category faster | Order: remembered, own habits, known words. Never replaces a choice | `POST /assistant/category` | Local. 20B by itself after a pause if allowed, or on tap | "Suggest with AI" is not shown | B U W |
| An icon for a new category, `assistant/ai`, `entry/CategoryField`, `CategoryList`, `CategorySheet`, `Categories` | A fitting picture for a name the word list does not know | The usual icon is there at once. AI replaces it, but never one that was picked by hand | `POST /assistant/icon` | 20B by itself after a pause if allowed, or on tap | The word list chooses. Nothing says AI | B W P |
| Remember "…" as …, `assistant/Remember` | Teach it once | Only after a tap. Can be changed or forgotten in Profile | `POST /hints`, `DELETE /hints/{id}` | Local | Same | B U W P |
| Describe bills, `forms/BillsForm`, `ScheduleRows` | Schedule several bills | One card for each. Missing dates are asked for, unknown amounts stay unknown | `POST /bills/batch` | Local. 20B on "Read it with AI" | Same cards from the rules | B U W P |
| Possible repeat on Bills, `assistant/tools` | Turn past payments into a bill | Shows dates and amounts. "Not a bill" is remembered | `POST /bills/batch`, dismissals | Local | Same | U W |
| Search, `activity/Search`, `assistant/hints` | "dining over 300 last month" | Real filters that can be taken off. A question can go to the chat | None | Local | Same | U W |
| Ask about these entries, Explain this spending, on Activity and Reports | Ask about what is on screen | The chat starts with exactly these entries and filters | `POST /assistant/turns` | Local, explained by 120B | Figures only | B U W |
| Monthly review on Reports | A fair look at a month | Same number of days as in the month before. One-off purchases, days that were not checked and loans are named | `POST /assistant/turns` | Local, explained by 120B | Figures only | B W |
| "Worth a look" in the nightly review, `assistant/hints` | Missing or doubled entries | Doubles, bills due that day, usual purchases | None | Local | Same | U |
| Savings goals on Plan, `assistant/Goals`, `forms/GoalForm` | Save for something | Progress and end month. Money put aside is kept out of what is free before payday | `POST /goals`, `PATCH, DELETE /goals/{id}` | Local | Same | B U W P |
| Next month's limit, `forms/LimitForm` | Try a limit before setting it | Now and then side by side, starts next month | `PATCH /plan` | Local | Same | B U P |
| Before payday, `forms/Purchase` | "Can I spend 5,000?" | Cash, less bills, loans and goals until payday. Saves nothing | None | Local | Same | U |
| Set up from a sentence, `forms/SetupForm` | Start faster | Salary, payday, limit and reserve to check. Records no salary | `PATCH /plan` | Local | Same | B U |
| Profile → Assistant, `assistant/Settings` | Stay in control | Seven switches, consent, remembered categories, delete chats. Take effect at once | `GET /assistant`, `PATCH /assistant/settings` | Local | Says that AI is not set up | B W P |
| Hidden amounts | Privacy | Chats are covered. No question can be asked meanwhile | Requests are cancelled | Local | Same | U W P |

## Not included

- **Speaking, photos of receipts and bank statements as files.** The two models read text only. The app has no button for them. Pasting several lines of text into "Describe entries" works.

## How it is tested

No test can reach Groq. `src/ai/guard.js` blocks every connection that leaves the computer, and one test makes sure of it. `src/ai/fake.js` stands in for Groq and plays right answers, wrong answers, refusals and lost connections. The tests therefore show that the app handles answers safely. They do not show how good the real models' sentences are. Only two real requests have been made so far, so read the first answers with care.

| Command | What it does |
| --- | --- |
| `npm.cmd test` | Everything on the server, on temporary collections in the database in Docker |
| `npm.cmd run e2e:assistant` | Uses the assistant in Chrome, on the connected website, with the stand-in |

## Where things are

| File | Contents |
| --- | --- |
| `src/ai/groq.js` | The only place that talks to Groq |
| `src/ai/budget.js`, `cache.js`, `settings.js`, `cli.js` | Limits, remembered answers, conditions, commands |
| `src/assistant/understand.js` | What a question means |
| `src/assistant/spending.js`, `habits.js`, `planning.js`, `talk.js` | The answers of the rules |
| `src/assistant/picture.js` | The figures AI may use |
| `src/assistant/memory.js` | The last five questions and answers of today |
| `src/assistant/open.js`, `sentences.js` | Open answers and insights: the job for AI, the sums, the checks on every sentence |
| `src/assistant/turns.js` | One question from start to end, and the history |
| `src/assistant/tasks.js`, `redact.js` | The smaller jobs for AI, what is taken out |
| `src/controllers/assistant.js` | The requests |
| `../Frontend/src/domain/{language,describe,suggest,observe,forecast,evidence}.js` | Reading words, suggestions, observations, looking ahead. Shared by the server and both apps |

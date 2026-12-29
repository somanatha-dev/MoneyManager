// Answers that look ahead, and changes that are prepared for the person to check. Nothing here saves anything.
const p = require('./parts')
const { say, rupees, count, total, round } = p
const { billLine, fact, goalNote } = require('./spending')
const { cadence, unpaid } = require('../../../Frontend/src/domain/bills.js')
const { payments } = require('../../../Frontend/src/domain/billCards.js')
const { nextPayday } = require('../../../Frontend/src/domain/allowance.js')
const { openLoans } = require('../../../Frontend/src/domain/insights.js')
const { advance, effective, shift, summary } = require('../../../Frontend/src/domain/model.js')
const { budgetPlan, forecast, goalPlan, monthlyBills } = require('../../../Frontend/src/domain/forecast.js')
const { readAmounts, readCategories, tidy } = require('../../../Frontend/src/domain/language.js')
const describe = require('../../../Frontend/src/domain/describe.js')
const { words } = require('../../../Frontend/src/domain/suggest.js')

const paydayAction = { label: 'Set your payday', to: { open: 'salary' } }

function due({ db, today, scope, question }) {
  const payday = nextPayday(db, today)
  const s = tidy(question)
  if (scope.cats && !db.bills.some((b) => b.status !== 'ended' && scope.cats.includes(b.cat))) {
    const [last] = p.pick(db, { types: ['expense'], cats: scope.cats, to: today })
    return {
      text: say`No bill for ${scope.name} is planned.${last ? say` The last entry was ${rupees(last.amount)} on ${p.fullDay(last.date)}.` : ''} Add it as a bill and I can tell you when it is due.`,
      action: { label: 'Add a bill', to: { open: 'addBill' } },
      follow: ['What is due before payday?'],
      scope,
    }
  }
  const toPayday = /\b(?:payday|salary|paid)\b/.test(s)
  if (toPayday && !payday)
    return {
      text: say`I do not know when you get paid. Set the day once and I can answer this every month.`,
      action: paydayAction,
      options: ['What is due this month?', 'What is due in the next 30 days?'],
      scope,
    }
  const overdue = /\b(?:overdue|late|missed)\b/.test(s)
  const named = scope.from && !toPayday
  const end = overdue
    ? shift(today, -1)
    : named
      ? scope.unit === 'month' && scope.from <= today
        ? p.lastDay(scope.from.slice(0, 7))
        : scope.to
      : payday
        ? shift(payday, -1)
        : shift(today, 30)
  const from = named && scope.from > today ? scope.from : ''
  const items = unpaid(db, today).filter((item) => item.due <= end && item.due >= from)
  const loans = openLoans(db).filter((loan) => loan.due && loan.due <= end && loan.due >= from)
  const refills = db.bills.filter((b) => b.status === 'active' && b.interval === null)
  const fixed = items.filter((item) => item.amount && !item.estimate)
  const guessed = items.filter((item) => item.amount && item.estimate)
  const unknown = items.filter((item) => !item.amount)
  const owed = loans.reduce((sum, loan) => sum + loan.rest, 0)
  const past = items.filter((item) => item.due < today)
  const until = overdue
    ? 'before today'
    : `${from ? `from ${p.label(from)} ` : ''}until ${p.label(end)}${!named && payday ? ', the day before payday' : ''}`
  const refillNote = refills.length
    ? ` ${p.list(refills.map((b) => b.name))} ${refills.length === 1 ? 'has' : 'have'} no fixed date.`
    : ''
  if (!items.length && !loans.length)
    return {
      text: say`No bills or loan payments are due ${until}.${refillNote}`,
      follow: ['What do my regular bills cost?', 'Can I spend something now?'],
      action: db.bills.length ? undefined : { label: 'Add a bill', to: { open: 'addBill' } },
      scope,
    }
  const known = total(fixed) + total(guessed) + owed
  const things = [
    items.length && count(items.length, 'bill'),
    loans.length && count(loans.length, 'loan payment'),
  ].filter(Boolean)
  return {
    text: say`${capital(p.list(things))} ${items.length + loans.length === 1 ? 'is' : 'are'} due ${until}${known ? say`, ${rupees(known)} as far as the amounts are known` : ''}.${
      past.length && !overdue
        ? ` ${count(past.length, 'bill')} ${past.length === 1 ? 'is' : 'are'} already late.`
        : ''
    }${unknown.length ? ` ${p.list(unknown.map((item) => item.b.name))} ${unknown.length === 1 ? 'has' : 'have'} no amount yet.` : ''}`,
    metrics: [
      ...(fixed.length ? [{ name: 'Fixed bills', value: total(fixed) }] : []),
      ...(guessed.length ? [{ name: 'Estimated bills', value: total(guessed) }] : []),
      ...loans.map((loan) => ({
        name: `Loan from ${loan.note || 'someone'}`,
        value: loan.rest,
        note: 'Due ' + p.label(loan.due),
        filter: { ids: [loan.id] },
      })),
    ],
    bills: items.map(billLine),
    source: say`Fixed amounts do not change. Estimates can.${refillNote}${payday || named || overdue ? '' : ' You have not set a payday, so this looks at the next 30 days.'}`,
    follow: ['Can I spend something now?', 'What do my regular bills cost?'],
    scope,
  }
}
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function bill({ db, today, scope }) {
  const b = db.bills.find((x) => x.id === scope.bill)
  if (!b)
    return {
      text: say`This bill is not in your list any more.`,
      action: { label: 'See your bills', to: { page: 'Bills' } },
      scope: {},
    }
  const paid = payments(db, b.group).filter((row) => row.date <= today)
  const next = unpaid(db, today).find((item) => item.b.id === b.id)
  if (scope.from) {
    const to = p.earlier(scope.to, today)
    const own = paid.filter((row) => row.date >= scope.from && row.date <= to)
    return {
      text: own.length
        ? say`You paid ${rupees(total(own))} for ${b.name} in ${scope.period}, in ${count(own.length, 'payment')}.`
        : say`No payment for ${b.name} is recorded in ${scope.period}.`,
      rows: own.length ? p.rowsOf({ ids: own.map((row) => row.id) }, own) : undefined,
      bills: next ? [billLine(next)] : undefined,
      follow: [`When is ${b.name} due?`],
      scope,
    }
  }
  const [last, before] = paid
  const gap = last && before && last.amount - before.amount
  const over = last && b.variable && b.amount && last.amount - b.amount
  return {
    text: say`${b.name}: ${
      next
        ? say`next due on ${p.fullDay(next.due)}${next.amount ? say`, ${next.estimate ? 'about ' : ''}${rupees(next.amount)}` : ', amount not known yet'}.`
        : b.interval === null
          ? 'it has no fixed date.'
          : 'nothing is due.'
    }${last ? say` The last payment was ${rupees(last.amount)} on ${p.fullDay(last.date)}.` : ' No payment is recorded yet.'}${
      gap ? say` That was ${rupees(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the one before.` : ''
    }${over ? say` It was ${rupees(Math.abs(over))} ${over > 0 ? 'above' : 'below'} your estimate.` : ''}`,
    metrics: paid
      .slice(0, 4)
      .map((row) => ({ name: 'Paid ' + p.fullDay(row.date), value: row.amount, filter: { ids: [row.id] } })),
    bills: next ? [billLine(next)] : undefined,
    source: say`${b.interval === null ? 'You refill it when needed.' : cadence(b.interval) + '.'} An entry does not say why a bill was higher, only by how much.`,
    follow: ['What is due before payday?', 'What do my regular bills cost?'],
    scope,
  }
}

function regular({ db, scope }) {
  const { regular: bills, total: monthly, unknown } = monthlyBills(db)
  if (!bills.length)
    return {
      text: say`You have no regular bills with an amount yet.`,
      action: { label: 'Add a bill', to: { open: 'addBill' } },
      scope,
    }
  return {
    text: say`Your ${count(bills.length, 'regular bill')} cost about ${rupees(monthly)} a month on average, ${rupees(monthly * 12)} a year.`,
    metrics: bills.slice(0, 10).map(({ b, monthly: value }) => ({
      name: b.name,
      value,
      note: b.interval === 1 ? (b.variable ? 'Estimate' : undefined) : cadence(b.interval),
    })),
    source: say`Bills that come every few months are spread over those months.${unknown.length ? ` ${p.list(unknown.map((b) => b.name))} ${unknown.length === 1 ? 'is' : 'are'} not counted, because the amount or date is not known.` : ''}`,
    action: { label: 'See your bills', to: { page: 'Bills' } },
    follow: ['What is due before payday?', 'What if a bill rises?'],
    scope,
  }
}

function debt({ db, today, scope }) {
  const loans = openLoans(db)
  if (!loans.length)
    return {
      text: say`You do not owe anything, going by your entries.`,
      follow: ['How much cash do I have?'],
      scope,
    }
  const owed = loans.reduce((sum, loan) => sum + loan.rest, 0)
  const late = loans.filter((loan) => loan.due && loan.due < today)
  const [next] = loans
  return {
    text: say`You still owe ${rupees(owed)}${loans.length > 1 ? `, in ${count(loans.length, 'loan')}` : ` to ${next.note || 'someone'}`}.${
      late.length
        ? ` ${count(late.length, 'payment')} ${late.length === 1 ? 'is' : 'are'} late.`
        : next.due
          ? ` The next one is due on ${p.fullDay(next.due)}.`
          : ''
    }`,
    metrics: loans.slice(0, 8).map((loan) => ({
      name: loan.note || 'Loan',
      value: loan.rest,
      note: loan.due ? (loan.due < today ? 'Was due ' : 'Due ') + p.label(loan.due) : 'No due date',
      filter: { ids: [loan.id, ...db.rows.filter((row) => row.loan === loan.id).map((row) => row.id)] },
    })),
    source: say`Borrowed, minus what you paid back. It is separate from your cash and your limit.`,
    action: { label: 'See what you owe', to: { open: 'debt' } },
    follow: ['How much cash do I have?', 'What is due before payday?'],
    scope,
  }
}

function goals({ db, today, scope }) {
  const all = db.goals || []
  if (!all.length)
    return {
      text: say`You have no savings goal yet. Tell me what you are saving for, how much it costs and what you can put aside each month.`,
      options: ['Save 50,000 for a trip at 5,000 a month'],
      scope,
    }
  const open = all.filter((goal) => !goal.done && goal.saved < goal.target)
  const [first] = open
  const plan = first && goalPlan(first, today)
  return {
    text: first
      ? say`You have put aside ${rupees(first.saved)} of ${rupees(first.target)} for “${first.name}”. With ${rupees(first.monthly)} a month it takes ${count(plan.count, 'more month')}, until ${p.label(plan.finish, { month: 'long', year: 'numeric' })}.`
      : say`All your goals are reached.`,
    metrics: all
      .slice(0, 8)
      .map((goal) => ({ name: goal.name, value: goal.saved, note: goalNote(goal, today) })),
    source: say`The money you put aside is still part of your cash.`,
    action: { label: 'See your goals', to: { page: 'Plan' } },
    follow: ['Can I spend something now?', 'How much did I save?'],
    scope,
  }
}

function purchase({ db, today, scope }) {
  if (!scope.cost)
    return { text: say`How much would it cost?`, ask: true, options: ['1,000', '5,000', '10,000'], scope }
  const payday = nextPayday(db, today)
  const end = payday ? shift(payday, -1) : p.lastDay(p.datePart(today))
  const f = forecast(db, today, { cost: scope.cost, until: end })
  const { left: budgetLeft } = summary(db, p.datePart(today) + '-01', today)
  const usual = f.usual ? round(f.usual) : 0
  const when = `${p.label(end)}${payday ? ', the day before payday' : ''}`
  const free = f.left - usual
  const past = budgetLeft != null && scope.cost - budgetLeft
  const over = past > 0 ? say` It would also take you ${rupees(past)} past this month’s limit.` : ''
  return {
    text: f.gap
      ? say`After spending ${rupees(scope.cost)}, your cash would not cover everything that is already planned. ${f.gap.date > today ? `By ${p.label(f.gap.date)}` : 'Right away'} you would be ${rupees(f.gap.short)} short${f.gap.name ? `, when ${f.gap.name} is due` : ''}.${over}`
      : say`After spending ${rupees(scope.cost)}, about ${rupees(f.left)} would be left on ${when}, once the bills, loans and goals I know of are covered.${
          usual
            ? free < 0
              ? say` Your usual everyday spending until then is about ${rupees(usual)}, which is more than that.`
              : say` Your usual everyday spending until then is about ${rupees(usual)}.`
            : ''
        }${over}`,
    metrics: [
      { name: 'Cash now', value: f.cash },
      { name: 'This purchase', value: -scope.cost },
      ...(f.fixed ? [{ name: 'Fixed bills', value: -f.fixed }] : []),
      ...(f.estimates ? [{ name: 'Estimated bills', value: -f.estimates }] : []),
      ...(f.owed ? [{ name: 'Loans due', value: -f.owed }] : []),
      ...(f.kept ? [{ name: 'Put aside for goals', value: -f.kept }] : []),
      ...(f.planned ? [{ name: 'This month’s part for goals', value: -f.planned }] : []),
      { name: 'Left before payday', value: f.left },
      ...(budgetLeft == null ? [] : [{ name: 'Left of this month’s limit', value: budgetLeft - scope.cost }]),
    ],
    bills: f.bills.length ? f.bills.slice(0, 12).map(billLine) : undefined,
    source: say`An estimate, not a promise.${f.pending.length ? ` ${p.list(f.pending.map((item) => item.b.name))} ${f.pending.length === 1 ? 'has' : 'have'} no amount yet, so ${f.pending.length === 1 ? 'it is' : 'they are'} not counted.` : ''}${
      payday ? '' : ' You have not set a payday, so this looks until the end of the month.'
    } Money that has not arrived is not counted.`,
    action: payday ? undefined : paydayAction,
    follow: ['What is due before payday?', 'How much can I still spend?'],
    facts: [
      fact('cost', 'The purchase', scope.cost),
      fact('cash', 'Cash now', f.cash),
      ...(f.fixed + f.estimates ? [fact('bills', 'Bills due before payday', f.fixed + f.estimates)] : []),
      ...(f.owed ? [fact('loans', 'Loan payments due before payday', f.owed)] : []),
      ...(f.kept + f.planned ? [fact('goals', 'Kept for savings goals', f.kept + f.planned)] : []),
      f.gap ? fact('short', 'Short by', f.gap.short) : fact('left', 'Left before payday', f.left),
      ...(usual ? [fact('usual', 'Usual everyday spending until then', usual)] : []),
    ],
    scope,
  }
}

/** "by ₹2,000", "to ₹10,000" or "by 10%", as the new amount. */
function changed(question, now) {
  const s = tidy(question)
  const down = /\b(?:drops?|falls?|decreas\w*|lower|less|reduc\w*|goes down|cut)\b/.test(s)
  const share = /(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/.exec(s)
  if (share && now) return Math.max(0, now + (down ? -1 : 1) * Math.round((now * Number(share[1])) / 100))
  const [amount] = readAmounts(question)
  if (!amount) return null
  const absolute = /\b(?:to|becomes?|were|was|is)\s*$/.test(
    tidy(question.slice(0, question.indexOf(amount.raw)))
  )
  return absolute ? amount.value : Math.max(0, now + (down ? -1 : 1) * amount.value)
}
function whatif({ db, today, scope, question }) {
  const month = advance(p.datePart(today), 1)
  const starting = scope.from && scope.from.slice(0, 7) >= month ? scope.from.slice(0, 7) : month
  const { salary = 0 } = effective(db.rates, starting)
  const plan = effective(db.plans, starting)
  const unchanged = 'Your saved plan has not changed.'
  const monthName = p.label(starting, { month: 'long', year: 'numeric' })
  if (/\b(?:salary|income|pay)\b/.test(tidy(question))) {
    const next = salary && changed(question, salary)
    if (!salary)
      return {
        text: say`No salary is saved, so I cannot work out a change.`,
        action: { label: 'Set your salary', to: { open: 'salary' } },
        scope,
      }
    if (next == null)
      return {
        text: say`By how much would it change?`,
        options: ['What if my salary drops by 5,000?', 'What if my salary rises by 5,000?'],
        scope,
      }
    const rest = plan.budget == null ? null : next - plan.budget
    return {
      text: say`With a salary of ${rupees(next)} from ${monthName}, you would get ${rupees(Math.abs(next - salary))} ${next < salary ? 'less' : 'more'} each month.${
        rest == null
          ? ''
          : rest < 0
            ? say` Your limit would be ${rupees(-rest)} more than you earn.`
            : say` ${rupees(rest)} would be left after your full limit.`
      }`,
      metrics: [
        { name: 'Salary now', value: salary },
        { name: 'Salary then', value: next },
        ...(plan.budget == null
          ? []
          : [
              { name: 'Monthly limit', value: plan.budget },
              { name: 'Left after the limit', value: rest },
            ]),
      ],
      source: say`${unchanged}`,
      follow: ['Help me plan next month’s budget'],
      scope,
    }
  }
  const { regular: bills, total: monthly } = monthlyBills(db)
  const b =
    db.bills.find((x) => x.id === scope.bill) ||
    (scope.cats?.length === 1 && db.bills.find((x) => x.cat === scope.cats[0] && x.status === 'active')) ||
    undefined
  // Rent may only be in the entries, without a schedule. Then the last payment is what it costs now.
  const lastPaid = scope.cats && p.pick(db, { cats: scope.cats, types: ['expense'], fixed: true })[0]
  const now = b?.amount ?? lastPaid?.amount
  const name = b?.name || scope.name || 'This cost'
  if (!now)
    return {
      text: say`Which cost would change, and by how much? I need a bill with an amount to start from.`,
      options: bills.slice(0, 3).map((x) => `What if ${x.b.name} rises by 10%?`),
      scope,
    }
  const next = changed(question, now)
  if (next == null)
    return {
      text: say`By how much would ${name} change? It is ${rupees(now)} now.`,
      options: [`What if ${name} rises by 500?`, `What if ${name} rises by 10%?`],
      scope: { ...scope, bill: b?.id },
    }
  const every = b?.interval || 1
  const each = Math.round((next - now) / every)
  const reserve = plan.fixed || 0
  const free = plan.budget == null ? null : plan.budget - reserve
  const word = each < 0 ? 'less' : 'more'
  return {
    text: say`If ${name} goes from ${rupees(now)} to ${rupees(next)}, you pay ${rupees(Math.abs(each))} ${word} a month, ${rupees(Math.abs(each) * 12)} ${word} a year.${
      free == null
        ? ''
        : say` With the same limit, everyday money goes from ${rupees(free)} to ${rupees(free - each)} a month from ${monthName}.`
    }`,
    metrics: [
      { name: `${name} now`, value: now, note: every > 1 ? cadence(every) : undefined },
      { name: `${name} then`, value: next, note: every > 1 ? cadence(every) : undefined },
      ...(free == null
        ? []
        : [
            { name: 'Kept for bills then', value: reserve + each },
            { name: 'Everyday money now', value: free },
            { name: 'Everyday money then', value: free - each },
          ]),
      ...(monthly && b ? [{ name: 'All regular bills then', value: monthly + each }] : []),
    ],
    source: say`${unchanged} This assumes that your limit${salary ? ' and salary stay' : ' stays'} the same.`,
    follow: ['Help me plan next month’s budget', 'What do my regular bills cost?'],
    facts:
      free == null
        ? undefined
        : [
            fact('more', 'The change each month', each, { direction: p.moved(each) }),
            fact('free', 'Everyday money now', free),
            fact('then', 'Everyday money after the change', free - each),
          ],
    scope: { ...scope, bill: b?.id },
  }
}

// ---- Changes to check before anything is saved

const proposal = (kind, draft) => ({ kind, draft })

function entries({ db, today, question }) {
  const rows = describe.readEntries(question, db, today)
  if (!rows.length)
    return {
      text: say`I could not find an amount in that. Write something like “120 lunch today and 60 auto”.`,
    }
  const amount = rows.reduce((sum, row) => sum + readAmounts(row.raw)[0].value, 0)
  const open = rows.filter((row) => row.type === 'expense' && !row.cat && row.link == null).length
  return {
    text: say`I prepared ${count(rows.length, 'entry', 'entries')}, ${rupees(amount)}${rows.length > 1 ? ' together' : ''}.${open ? ` ${open === 1 && rows.length === 1 ? 'It still needs' : `${count(open, 'entry', 'entries')} still ${open === 1 ? 'needs' : 'need'}`} a category.` : ''} Nothing is saved until you confirm.`,
    proposal: proposal('entries', { rows: rows.map(({ key, ...row }) => ({ ...row, id: key })) }),
  }
}
function bills({ db, today, question }) {
  const found = describe.readBills(question, db, today)
  if (!found.length)
    return {
      text: say`Which bill is it, and how often does it come?`,
      options: ['Wi-Fi 799 monthly on the 29th'],
    }
  const asks = found.filter((b) => b.unsaid.length)
  return {
    text: say`I prepared ${count(found.length, 'bill')}: ${p.list(found.map((b) => b.name))}.${asks.length ? ` ${asks.length === found.length && found.length === 1 ? 'Something is' : `${count(asks.length, 'bill')} ${asks.length === 1 ? 'is' : 'are'}`} still missing a detail, so please check.` : ''}${
      describe.isTooOften(question) ? ' Bills repeat by the month here, so weekly ones do not fit.' : ''
    } Nothing is saved until you confirm.`,
    proposal: proposal('bills', { bills: found.map(({ changes, status, group, ...b }) => b) }),
  }
}
function goal({ today, question }) {
  const { name, target, monthly: said, months } = describe.readGoal(question)
  // With a deadline the monthly part follows from it, rounded up so that the last month is not too late.
  const monthly = said ?? (target && months ? Math.ceil(target / months / 100) * 100 : null)
  const plan = monthly && goalPlan({ target, monthly }, today)
  return {
    text: plan
      ? !said
        ? say`To save ${rupees(target)}${name ? ` for “${name}”` : ''} in ${count(months, 'month')} you would put aside ${rupees(monthly)} each month, until ${p.label(plan.finish, { month: 'long', year: 'numeric' })}. Nothing is saved until you confirm.`
        : say`Saving ${rupees(target)}${name ? ` for “${name}”` : ''} with ${rupees(monthly)} a month takes ${count(plan.count, 'contribution')} from zero, until ${p.label(plan.finish, { month: 'long', year: 'numeric' })}. Nothing is saved until you confirm.`
      : say`I prepared a goal of ${rupees(target)}${name ? ` for “${name}”` : ''}. Choose what you want to put aside each month.`,
    proposal: proposal('goal', { name, target, monthly, saved: 0 }),
  }
}
function budget({ db, today, question }) {
  const plan = budgetPlan(db, today)
  const [said] = readAmounts(question)
  const month = p.label(plan.month, { month: 'long' })
  const limit = said?.value ?? plan.budget
  const { total: scheduled, pending } = plan.bills
  return {
    text: say`${said ? say`A limit of ${rupees(said.value)} from ${month}.` : limit == null ? say`You have no limit yet, so choose one for ${month}.` : say`For ${month}, your limit stays ${rupees(limit)} unless you change it.`}${
      scheduled
        ? say` Bills of ${rupees(scheduled)} are scheduled for that month.`
        : ` No bills are scheduled for that month.`
    }${plan.usual ? say` You usually spend about ${rupees(round(plan.usual))} a day apart from bills.` : ''} Nothing changes until you confirm.`,
    metrics: [
      ...(plan.salary ? [{ name: 'Salary', value: plan.salary }] : []),
      ...(plan.current.budget == null ? [] : [{ name: 'Limit now', value: plan.current.budget }]),
      { name: 'Kept for bills now', value: plan.current.fixed },
      { name: `Bills in ${month}`, value: scheduled },
      ...(plan.saving ? [{ name: 'Parts for your goals', value: plan.saving }] : []),
    ],
    source: pending.length
      ? say`${p.list(pending.map(({ b }) => b.name))} ${pending.length === 1 ? 'has' : 'have'} no amount yet and ${pending.length === 1 ? 'is' : 'are'} not counted.`
      : undefined,
    proposal: proposal('budget', { since: plan.month, budget: limit ?? null, fixed: plan.fixed }),
    facts:
      limit == null || !plan.usual
        ? undefined
        : [
            fact('limit', 'The limit', limit),
            fact('bills', 'Bills scheduled', scheduled),
            fact('everyday', 'Usual everyday spending for a whole month', round(plan.usual * plan.length)),
            ...(plan.salary ? [fact('salary', 'Salary', plan.salary)] : []),
            ...(plan.saving ? [fact('goals', 'Parts for savings goals', plan.saving)] : []),
          ],
  }
}
function setup({ today, question }) {
  const { costs, empty, today: _, ...values } = describe.readSetup(question, today)
  if (empty)
    return {
      text: say`Tell me what you earn, your regular bills and what you want to save.`,
      options: ['I earn 40,000 a month and pay 9,500 rent'],
    }
  const said = Object.values(values).filter(Boolean).length
  return {
    text: say`I filled in ${count(said, 'number')} for your plan. Check them, and change whatever is not right. This does not record a salary or a payment.`,
    metrics: costs.length ? costs.map(({ name, amount }) => ({ name, value: amount })) : undefined,
    proposal: proposal('setup', values),
  }
}
function hint({ db, question }) {
  const s = question.replace(
    /^\s*(?:please\s+)?(?:remember|always (?:put|use|count|save|file)|from now on,?)\s+(?:that\s+)?/i,
    ''
  )
  const found = readCategories(db, s)
  const pattern = words(s.split(/\s+(?:as|is|are|under|in|to|into|for|goes|belongs)\b/i)[0])
  const cat = found?.cats.length === 1 && db.cats.find((x) => x.id === found.cats[0])
  if (!cat || cat.archived || !pattern)
    return { text: say`Which description, and which category? Write it like “remember milk as Groceries”.` }
  return {
    text: say`From now on “${pattern}” would be suggested as ${cat.name}. Entries that are already saved do not change.`,
    proposal: proposal('hint', { words: pattern, cat: cat.id }),
  }
}

module.exports = {
  due,
  bill,
  regular,
  debt,
  goals,
  purchase,
  whatif,
  entries,
  bills,
  goal,
  budget,
  setup,
  hint,
}

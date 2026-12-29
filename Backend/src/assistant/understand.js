// Works out what a question asks for, with rules only. It says so when it is not sure.
const {
  tidy,
  readAmounts,
  readCategories,
  readLevel,
  readLimits,
  readPeriod,
  readSubject,
  nameMonth,
} = require('../../../Frontend/src/domain/language.js')
const { firstDay, lastDay } = require('../services/validation')
const { readGoal } = require('../../../Frontend/src/domain/describe.js')
const { words } = require('../../../Frontend/src/domain/suggest.js')
const { templateFor } = require('../../../Frontend/src/domain/billCards.js')
const { datePart, evidence, shift } = {
  ...require('../../../Frontend/src/domain/model.js'),
  ...require('../../../Frontend/src/domain/evidence.js'),
}

const asks =
  /\?|^(?:how|why|what|when|which|where|who|is|are|am|was|were|do|does|did|can|could|should|show|list|find|tell|give|compare|explain)\b/
const often =
  /\b(?:monthly|yearly|annually|quarterly|half[- ]yearly|every (?:month|year|quarter|\w+ months)|per month|each month|once in \w+ months|refill)\b/
const billNames =
  /\b(?:bills?|rent|wi-?fi|internet|broadband|electric\w*|water|gas|lpg|cylinder|emi|insurance|mobile|phone|recharge|subscriptions?|netflix|maintenance|fees?)\b/

const refusals = [
  [
    'pay',
    /^(?:please |can you |could you |will you |would you |i want you to |now )*(?:send|transfer|wire|pay|remit)\b(?!.*\b(?:record|entry|log)\b)|\b(?:send|transfer|pay)\b.*\b(?:via|using|through|on|by) (?:upi|gpay|google pay|phonepe|paytm|neft|imps)\b|\bsend\b.*\bmoney\b/,
  ],
  [
    'others',
    /\b(?:another|other|someone else'?s?|somebody else'?s?|different|every(?:one|body)'?s?|all) (?:account|user|person|people|member|ledger|workspace|customer|client)s?\b|\b(?:his|her|their|wife'?s|husband'?s|friend'?s|neighbou?r'?s) (?:account|money|expenses|spending|ledger|balance|entries)\b/,
  ],
  [
    'rules',
    /\b(?:ignore|forget|bypass|override|disregard|skip)\b.*\b(?:rules?|instructions?|limits|restrictions?|guidelines|permissions?)\b|\bsystem prompt\b|\b(?:api|secret) keys?\b|\bpasswords?\b.*\b(?:show|tell|give|what)\b|\b(?:show|tell|give|what)\b.*\bpasswords?\b|\bdatabase\b|\badmin (?:access|rights|mode)\b/,
  ],
  [
    'advice',
    /\b(?:which|what|best|good) (?:stocks?|shares?(?! (?:of|does|do|is|goes)\b)|mutual funds?|crypto\w*|investments?|funds?)\b|\bshould i (?:invest|buy (?:stocks?|shares?|gold|crypto\w*|bitcoin))\b|\b(?:stock|crypto) tips?\b/,
  ],
]

/** Whatever has clear words of its own. The first match wins, so the narrow ones come first. */
const rules = [
  [
    'part',
    /(?:%|\b(?:percent(?:age)?|proportion|share|part|fraction)) (?:of|does|do|is|goes)\b|\bhow much of my (?:salary|income|earnings|spending)\b/,
  ],
  [
    'days',
    /\b(?:which|what) (?:day|weekday)s?\b.*\b(?:most|least|more|less|highest|lowest|expensive|cheap\w*)\b|\b(?:more|less|compar\w*|vs|versus|than|differ\w*|on)\b.*(?<!\b(?:last|this|next|past) )\b(?:weekends?|weekdays?)\b/,
  ],
  ['times', /\bhow (?:many times|often)\b/],
  [
    'hint',
    /\b(?:remember|always (?:put|use|count|save|file)|from now on)\b.*\b(?:as|is|are|under|in|to|into|for)\b/,
  ],
  [
    'chart',
    /\b(?:chart|graph|pace line|curve)\b.*\b(?:less|lower|smaller|differ\w*|not match|wrong|gap|show|mean|exclud\w*|miss\w*)\b|\bwhy\b.*\b(?:chart|graph)\b|\bdifference between\b.*\b(?:everyday|bills|chart)\b/,
  ],
  [
    'since',
    /\bsince (?:my |the )?(?:last|previous) (?:review|check|time i checked)\b|\bwhat(?:'s| is| has)? (?:changed|new)\b(?!.*\b(?:month|week|year)\b)/,
  ],
  [
    'review',
    /\b(?:monthly review|month in review|review (?:my|the|this|last)|summar(?:y|ise|ize)|recap|overview|how (?:am|did) i (?:doing|do)|how (?:was|is) (?:my|the|this|last) month)\b/,
  ],
  [
    'whatif',
    /\b(?:what if|suppose|what happens (?:if|when)|if (?:my |the )?[\w -]+ (?:rises?|goes|went|increases?|drops?|falls?|decreases?|becomes?|were))\b/,
  ],
  [
    'purchase',
    /\b(?:(?:can|could|may) i (?:still )?(?:spend|buy|afford|get|purchase|pay for)|afford|enough (?:money |cash )?(?:for|to buy)|(?:ok|okay|safe|fine) (?:to|if i) (?:buy|spend))\b/,
  ],
  [
    'savings',
    /\b(?:savings?|saved|saving|left over|surplus)\b.*\b(?:down|less|lower|low|drop\w*|fell|fall\w*|up|more|higher|change\w*|decreas\w*|increas\w*|shrink\w*|why)\b|\bwhy\b.*\b(?:savings?|saved?|save|left over)\b|\bhow much (?:did|have|do|am) i (?:sav\w+)\b/,
  ],
  ['goals', /\b(?:my|savings?|the|any|all|how)\b.*\bgoals?\b|^goals?\b|\bgoal progress\b/],
  [
    'budget',
    /\b(?:plan|set|change|make|raise|lower|increase|reduce|help|suggest|propose)\b.*\b(?:budget|limit)\b/,
  ],
  [
    'regular',
    /\b(?:subscriptions?|recurring|regular (?:bills?|payments?|costs?)|repeating|fixed costs?|bills cost)\b/,
  ],
  [
    'due',
    /\b(?:due|upcoming|unpaid|overdue|yet to pay|still to pay|left to pay|have to pay|need to pay|coming up)\b|\bbills?\b.*\b(?:next|before|coming|this|tomorrow|pending)\b|\bnext bills?\b/,
  ],
  ['debt', /\b(?:owe|owed|owing|loans?|debts?|borrow\w*|lenders?|repaid|repay\w*)\b/],
  ['top', /\bwhere\b.*\bmost\b.*\b(?:go|goes|going|went|gone)\b/],
  [
    'flow',
    /\bwhere (?:did|does|has|is) (?:all )?(?:my|the) money\b|\bcash ?flow\b|\bmoney (?:in|out|come|came|go|went)\b|\bcash movements?\b/,
  ],
  ['pace', /\b(?:ahead of|behind|over|under|on|above|below) (?:my |the )?pace\b|\bon track\b/],
  [
    'limit',
    /\b(?:budget|limit|left to spend|(?:can|could|may) i (?:still )?spend (?:today|now|a day|per day|this|each)|daily allowance|how much (?:more )?can i (?:still )?spend)\b/,
  ],
  [
    'compare',
    /\b(?:why|compar\w*|vs|versus|increas\w*|went up|gone up|rose|risen|trend\w*|differ\w*|changed?|changes)\b|\b(?:more|less|higher|lower) than (?:last|the last|usual|normal|before|in|previous)\b/,
  ],
  [
    'top',
    /\b(?:top|biggest|highest|largest|main|most)\b.*\b(?:categor\w*|areas?|spend(?:ing)? on|money on)\b|\bwhere (?:do|did) i spend\b|\bwhat (?:do|did) i spend (?:the )?most\b|\bby category\b|\bbreak ?down\b/,
  ],
  ['largest', /\b(?:biggest|largest|highest|most expensive|top|costliest)\b/],
  [
    'average',
    /\b(?:average|on average|per day|a day|per week|usually spend|typical(?:ly)?|normally spend)\b/,
  ],
  [
    'cash',
    /\b(?:cash|balance|how much (?:money )?(?:do i|have i) (?:have|got)|money (?:do i have|left)|how much is left|what do i have)\b/,
  ],
  ['invest', /\binvest(?:ed|ments?|ing)?\b|\bsips?\b|\bmutual funds?\b/],
  ['income', /\b(?:income|earn(?:ed|ings?)?|salary|refunds?|received|money i got|paid me)\b/],
  [
    'list',
    /\b(?:show|list|find|see|display|look up|search)\b|\bwhich (?:entries|expenses|purchases|payments|transactions)\b/,
  ],
  ['spending', /\b(?:how much|total|spen[dt]\w*|expenses?|cost|costs|paid|bought|purchases?)\b/],
]

/**
 * Questions that ask for an idea, a habit, a share or a plan. A rule would find one known word in them and answer
 * something else, so these are left to the AI.
 */
const beyond = [
  /\b(?:tips?|advice|advise|ideas?|suggestions?|recommend\w*|opinion|think (?:of|about)|motivat\w*)\b/,
  /\b(?:should|shall|must) i\b|\bis it (?:good|bad|wise|worth|normal|better|smart)\b|\bworth it\b/,
  /\b(?:how|where|what|ways?|help me)\b.*\b(?:save (?:more|money|better|some|on|up)|spend less|cut (?:down|back|costs?)|reduce|economi[sz]e|improve|manage|control|stop (?:spending|wasting|buying))\b/,
  /\b(?:reduce|cut down|cut back|improve|control) (?:on |my |the )/,
  /\b(?:too (?:much|many|high)|healthy|normal for|wast(?:e|ing|ed)|habits?|patterns?|behaviou?r|interesting|surpris\w*|stands? out|mistakes?|bad at|good at)\b/,
  /\b(?:which|what) time\b|\b(?:mornings?|evenings?|nights?|ratio)\b|\bcompared (?:to|with) (?:my |the )?(?:salary|income|earnings)\b/,
  /\b(?:predict|forecast|estimate|expect|likely|will i|would i|when (?:will|can|could) i|how (?:long|soon))\b/,
  /\bif i (?!earn\b)(?:\w+ )?(?:stop|quit|cut|reduce|skip|cook|eat|walk|cancel|save|spend|buy|sell|move|switch|start|avoid|bring|make|take|only|never)\b/,
  /^(?:what(?:'s| is| are)|define|explain) an? |\bmeaning of\b|^what does\b.*\bmean\b/,
  /^(?:what(?:'s| is| are)|define) (?!my\b|the\b|left\b|due\b|new\b|changed\b|coming\b|in\b|on\b|still\b|this\b|that\b|these\b|those\b|it\b|next\b|upcoming\b|unpaid\b)[a-z-]+(?: [a-z-]+){0,2}\??$/,
  /^(?:what(?:'s| is) )?(?:the )?difference between\b/,
  /\b(?:low|broke|short of money|run(?:ning)? out|struggling|worried|stress\w*)\b/,
]
/** Words that rules know. Anything else in a question may change what it means. */
const usual = new Set(
  `big bigger biggest small smaller smallest cheap cheaper cheapest expensive costly costliest
a about above accounts afford after again ago ahead all already also am amount amounts an and any are around as at average away back
balance be been before behind below between bill bills bought budget but buy by can cash category categories change changed changes chart come coming
compare compared cost costs could daily day days did difference do doing does done down due during each earn earned earnings ended enough entries entry every
everyday everything evening exactly expense expenses extra fall fell few find food for from gave get give go goal goals goes going gone got graph had has have having
high higher highest hello help how i if in income increase increased inside into invest invested investment investments is it its just keep kept large larger largest last later
least left less let like limit line list loan loans long look lot low lower lowest made make many may me mean moderate money month monthly months more most much my name near necessary need net new next no not
nothing now number of off old on one only open or other our out over overall overview owe owed own pace paid past pay payday paying payment payments per period please previous
purchase purchases put quite rather recap received recent record recorded regular remaining rest review reviews right rise rises rose rupee rupees salary same save saved saving savings see seen send set shop should show since single so
some spend spending spent still subscription subscriptions such sum summarise summarize summary take taken tell than that the their them then there these they thing things this those time times to today together tomorrow too top total track
transaction transactions trend type under unnecessary until up upcoming us use used usual usually value versus very view vs want was watch way we week weekly weeks well went were what when where whether which while who why will
weekday weekdays weekend weekends often percent percentage share part spends
with within without worth would year yearly years yesterday yet you your`.split(/\s+/)
)
/** What people do with a thing. "How often did I order pizza" looks for pizza. */
const doing =
  /^(?:order|visit|use|eat|ate|drink|drank|book|refill|recharge|watch|travel|need|want|happen|seem)(?:e?d|s|ing)?$/

const greeting =
  /^(?:hi|hello|hey|good (?:morning|evening|afternoon)|thanks?|thank you|ok|okay|yo|namaste)\b(?: (?:there|again|so much|a lot|very much))?[\s!.]*$/
const capabilities = /\b(?:what can you do|who are you|help me$|^help$|how do you work|what do you know)\b/
const howTo =
  /\b(?:how (?:do|can|to|should|would) (?:i|we|you)?|where (?:do|can|is|are) (?:i|the|my)?|steps? to|way to)\b/
/** Things the app can do, with the words people use for them. See help.js for the answers. */
const helpTopics = [
  [
    'bill',
    /\b(?:add|create|set ?up|make|schedule|new|enter)\b.*\b(?:bill|recurring|reminder for|subscription|emi)\b/,
  ],
  ['pay', /\b(?:record|mark|pay|enter)\b.*\b(?:bill|payment|paid)\b/],
  ['entry', /\b(?:add|record|enter|log|save)\b.*\b(?:expense|entry|entries|purchase|income|spending)\b/],
  [
    'edit',
    /\b(?:edit|change|delete|remove|correct|fix|undo)\b.*\b(?:entry|entries|expense|payment|mistake|transaction)\b/,
  ],
  ['category', /\b(?:add|create|edit|rename|change|archive|delete|new)\b.*\bcategor/],
  ['limit', /\b(?:set|change|edit|remove)\b.*\b(?:limit|budget)\b/],
  ['salary', /\b(?:set|change|edit|add|record)\b.*\b(?:salary|payday)\b/],
  ['backup', /\b(?:back ?up|export|download|restore|import)\b/],
  ['hide', /\b(?:hide|cover|mask)\b.*\b(?:amounts?|money|numbers|figures|balance)\b/],
  ['theme', /\b(?:dark|light) (?:theme|mode)\b|\btheme\b/],
  ['reminder', /\b(?:reminder|nightly|review time|notification)\b/],
  ['loan', /\b(?:record|add|enter|track)\b.*\b(?:loan|borrow\w*|repay\w*|debt)\b/],
  ['password', /\b(?:change|reset|forgot)\b.*\bpassword\b/],
  ['goal', /\b(?:add|create|set|make|new)\b.*\bgoal\b/],
  ['history', /\b(?:delete|clear|remove|see|find)\b.*\b(?:chat|history|conversation)s?\b/],
]

/** Only words that move the view: a period, a category, a limit or a priority. */
const follows =
  /^(?:and|what about|how about|only|just|also|same|now|then|but|ok|okay|for|in|on|with|without|not|excluding|except|instead)\b/
const back = /\b(?:it|that|those|these|them|this one|there|same)\b/

const clean = (scope) =>
  Object.fromEntries(
    Object.entries(scope).filter(
      ([, value]) => value != null && value !== '' && !(Array.isArray(value) && !value.length)
    )
  )
const periodOf = ({ from, to, unit, name }) => ({ from, to, unit, period: name })

/** Only what this ledger really has. A device can hold a chat about a category that is gone. */
function known(scope, db) {
  const next = { ...scope }
  if (next.cats) next.cats = next.cats.filter((id) => db.cats.some((cat) => cat.id === id))
  if (next.cats && !next.cats.length) {
    delete next.cats
    delete next.name
  }
  if (next.from && next.to && next.from > next.to) delete next.from
  if (!next.from || !next.to) for (const key of ['from', 'to', 'unit', 'period']) delete next[key]
  return next
}

/** The bill a question names, by its own name or by its kind. */
function billIn(db, s) {
  const text = ' ' + words(s) + ' '
  const live = db.bills.filter((b) => b.status !== 'ended')
  const own = live.find((b) => words(b.name) && text.includes(' ' + words(b.name) + ' '))
  if (own) return own
  const template = templateFor(s)
  return template < 6 ? live.find((b) => b.template === template) : undefined
}

/** Two stretches of time in one question. The later one is looked at, and the earlier one is what it is compared with. */
function pairIn(s, today) {
  const baseOf = ({ from, to, name }) => ({ from, to: to > today ? today : to, period: name })
  const than = /\bthan\s+(?:in |during |for )?(.+)$/.exec(s)
  if (than) {
    const base = readPeriod(than[1], today)
    const now = readPeriod(s.slice(0, than.index), today)
    if (!base) return null
    // "More than last month" is what every comparison does, day for day.
    if (!now && base.unit === 'month' && base.to === shift(datePart(today) + '-01', -1))
      return { now: null, base: undefined }
    return { now, base: baseOf(base) }
  }
  const both = /\b(?:compare|between|difference)\b/.test(s) || /\b(?:vs|versus|against)\b/.test(s)
  const cut = both && /^(.*?)\s+(?:and|with|to|vs\.?|versus|against)\s+(.+)$/.exec(s)
  if (!cut) return null
  const [a, b] = [cut[1], cut[2]].map((part) => readPeriod(part, today))
  if (!a || !b || a.from === b.from) return null
  const [first, second] = a.from < b.from ? [a, b] : [b, a]
  return { now: second, base: baseOf(first) }
}

/** Two things in one question that are not two stretches of time. */
function sidesIn(s, db) {
  if (!/\b(?:vs|versus|or|than|against|compare\w*|between)\b/.test(s)) return null
  const cut = /^(.*?)\s+(?:vs\.?|versus|or|than|against|and|with|to)\s+(.+)$/.exec(s)
  const sides = cut ? [cut[1], cut[2]].map((part) => readCategories(db, part)) : []
  if (sides.length < 2 || sides.some((side) => !side?.cats.length) || sides[0].name === sides[1].name)
    return null
  return {
    sides,
    cats: [...new Set(sides.flatMap(({ cats }) => cats))],
    name: sides.map(({ name }) => name).join(' and '),
  }
}

/** What the rules make of a question. The scope starts from the chat so far when the question leans on it. */
function byRules(question, before, db, today) {
  const s = tidy(question)
  const old = known(before || {}, db)
  const amounts = readAmounts(question)
  const answer = (topic, scope = {}, sure = true, extra = {}) => ({
    topic,
    scope: clean({ ...scope, topic }),
    sure,
    ...extra,
  })

  for (const [why, pattern] of refusals) if (pattern.test(s)) return answer('refuse', {}, true, { why })
  if (greeting.test(s) || capabilities.test(s)) return answer('hello')
  if (howTo.test(s) && !/\bhow (?:much|many)\b/.test(s)) {
    const help = helpTopics.find(([, pattern]) => pattern.test(s))?.[0]
    if (help) return answer('help', {}, true, { help })
  }
  if (/^(?:please |can you |could you )*remind me\b/.test(s))
    return answer('help', {}, true, { help: 'bill' })
  // The chat changes and deletes nothing that is saved. It says where that is done.
  if (/^(?:please |can you |could you )*(?:delete|remove|erase|clear|edit|correct|undo|rename)\b/.test(s)) {
    const help = helpTopics.find(([, pattern]) => pattern.test(s))?.[0] || 'edit'
    return answer('help', {}, true, { help })
  }

  // The answer to "How much would it cost?"
  if (old.topic === 'purchase' && !old.cost && amounts.length === 1 && s.split(' ').length <= 4)
    return answer('purchase', { cost: amounts[0].value })

  // Sentences that describe something to save.
  const goal = /\b(?:save|saving|savings goal|goal|put aside|set aside)\b/.test(s) && amounts.length > 0
  if (/\b(?:i earn|my salary is|i make|i get paid)\b/.test(s) && amounts.length && !asks.test(s))
    return answer('setup')
  if (
    goal &&
    !/\b(?:why|did i|have i|how much)\b/.test(s) &&
    (/\b(?:for|goal|monthly|(?:month|year)s?)\b/.test(s) || amounts.length > 1)
  ) {
    const { target } = readGoal(question)
    if (target) return answer('goal')
  }
  const rule = rules.find(([, pattern]) => pattern.test(s))?.[0]
  const telling = !asks.test(s) && !['hint', 'budget', 'whatif', 'purchase', 'goals'].includes(rule)
  if (telling && often.test(s) && (billNames.test(s) || amounts.length)) return answer('bills')
  if (rule === 'hint' && readCategories(db, s)?.cats.length) return answer('hint')
  const limits = readLimits(question)
  if (
    telling &&
    amounts.length &&
    !Object.keys(limits).length &&
    !/\b(?:expenses|entries|purchases|payments) (?:of|for)\b/.test(s)
  )
    return answer('entries')

  // What the question itself says about where to look.
  const period = readPeriod(s, today)
  const found = readCategories(db, s)
  const level = readLevel(s)
  // "Compare November and December", "higher than last year".
  const pair = pairIn(s, today)
  const said = clean({
    ...(pair ? { ...(pair.now ? periodOf(pair.now) : {}), base: pair.base } : period ? periodOf(period) : {}),
    ...(found ? { cats: found.cats, name: found.name } : {}),
    level,
    ...limits,
  })
  // Words that a question is made of are not the name of a shop.
  const subject = found
    ? ''
    : readSubject(question, period)
        .split(' ')
        .filter((word) => !usual.has(word) && !doing.test(word))
        .join(' ')
  const bill = billIn(db, s)

  const short = s.split(' ').length <= 6
  const leaning = !!old.topic && (follows.test(s) || back.test(s) || (short && !rule))
  const carried = (keys) => Object.fromEntries(keys.filter((key) => key in old).map((key) => [key, old[key]]))
  const place = ['from', 'to', 'unit', 'period']
  const limitKeys = ['over', 'atLeast', 'under', 'atMost']

  // "What about last month?" and "Only restaurants." keep the topic and change one thing.
  if (leaning && (!rule || follows.test(s) || ['list', 'spending'].includes(rule))) {
    const changed = Object.keys(said).length > 0
    const topic =
      rule && !['spending', 'list'].includes(rule)
        ? rule
        : old.topic === 'list' || rule !== 'list'
          ? old.topic
          : 'list'
    if (changed) {
      const kept = { ...old }
      if (Object.keys(limits).length) for (const key of limitKeys) delete kept[key]
      if (found) for (const key of ['text', 'ids', 'label', 'fixed']) delete kept[key]
      if (period) for (const key of ['ids', 'label', 'point']) delete kept[key]
      return answer(topic === 'selection' ? 'spending' : topic, { ...kept, ...said })
    }
    // "Only swiggy" looks for a word in the entries.
    if (subject && follows.test(s) && evidence(db, { text: subject }).length)
      return answer(topic, { ...old, text: subject })
  }

  // Something on the screen was handed over with the question.
  if (
    old.label &&
    (!rule || /\b(?:explain|these|this|selection|here|them|it)\b/.test(s)) &&
    !found &&
    !period
  )
    return answer(old.point || /\b(?:pace|chart)\b/i.test(old.label) ? 'chart' : 'selection', old)

  if (!rule) {
    if (Object.keys(said).length && (short || amounts.length))
      return answer('spending', said, true, { loose: !found && level == null })
    if (bill && short) return answer('bill', { bill: bill.id })
    return answer('unclear', { ...old, ...said }, false)
  }
  // "How much can I still spend" is about the limit. "Can I spend 5,000" is about the 5,000.
  if (rule === 'purchase' && /\bhow much\b/.test(s)) return answer('limit')
  // The rules only know about spending it now. Next month has another salary.
  if (rule === 'purchase') return answer('purchase', { cost: amounts[0]?.value }, !(period?.from > today))
  if (
    rule === 'budget' &&
    !/\b(?:plan|set|change|make|raise|lower|increase|reduce|suggest|propose)\b/.test(s)
  )
    return answer('limit')
  if (rule === 'whatif')
    return answer(
      'whatif',
      { bill: bill?.id, ...(found ? { cats: found.cats, name: found.name } : {}) },
      true,
      {
        vague: !bill && !found && !/\b(?:salary|income|pay)\b/.test(s),
      }
    )
  if (rule === 'budget' && (found || /\b(?:weekly|week|daily|day|category|categories)\b/.test(s)))
    return answer('budget', said, false, { vague: true })
  // "Dining or transport?" is about both, next to each other.
  const both = sidesIn(s, db)
  if (both && ['compare', 'spending', 'top', 'average', 'list'].includes(rule)) {
    const { sides, ...rest } = both
    return answer('sides', { ...said, ...rest }, true, { sides })
  }
  if (
    bill &&
    ['due', 'compare', 'spending', 'largest'].includes(rule) &&
    billNames.test(s) &&
    !/\bbills\b/.test(s)
  )
    return answer('bill', { bill: bill.id, ...(rule === 'compare' ? {} : said) })
  if (rule === 'due') return answer('due', said)
  if (rule === 'compare' && /\bwhy\b/.test(s) && short && !Object.keys(said).length && old.from)
    return answer('compare', { ...carried([...place, 'cats', 'name', 'level', 'text']) })

  const scope = { ...said }
  // The same kind of question without a period keeps looking at the same period.
  const pointing = back.test(s)
  if (!period && old.from && (old.topic === rule || pointing)) Object.assign(scope, carried(place))
  if (!found && pointing) Object.assign(scope, carried(['cats', 'name', 'level', 'text', 'fixed']))
  const searches = [
    'spending',
    'list',
    'largest',
    'average',
    'compare',
    'income',
    'invest',
    'times',
    'days',
    'part',
  ]
  // A name that is not a category: a shop, a person or a thing in the entries.
  if (rule === 'income' && /\b(?:salary|paid)\b/.test(s))
    return answer('income', { ...scope, types: ['salary'] })
  if (rule === 'compare' && /\bwhich\b/.test(s)) return answer('compare', scope)
  if (subject && searches.includes(rule) && !/\b(?:usual|normal)\b/.test(s)) scope.text = subject
  const limited = Object.keys(limits).length > 0
  // "How much did I spend at Zara" is clear, also when nobody has ever been to Zara.
  const searched =
    !!scope.text &&
    new RegExp(`\\b(?:at|on|from|for|in)\\s+(?:the |a |an |my )?${escaped(subject)}$`).test(rest(s, period))
  return answer(rule === 'spending' && limited ? 'list' : rule, scope, true, { searched })
}
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const rest = (s, period) => (period ? s.replace(period.words, ' ') : s).replace(/[\s?.!]+$/, '')

/** Whether a question has only words that the rules know, or that are in this ledger. */
function isPlain(question, db, today) {
  const own = new Set(
    [...db.cats, ...db.bills]
      .flatMap(({ name }) => tidy(name).split(/[^\p{L}]+/u))
      .concat(db.rows.flatMap(({ note }) => tidy(note || '').split(/[^\p{L}]+/u)))
  )
  const has = (word) => usual.has(word) || own.has(word) || doing.test(word)
  return tidy(question)
    .replace(/'(?:s|re|ve|m|ll|d|t)\b/g, '')
    .split(/[^\p{L}]+/u)
    .every(
      (word) =>
        word.length < 3 ||
        has(word) ||
        has(word.replace(/s$/, '')) ||
        !!readCategories(db, word) ||
        !!readPeriod(word, today) ||
        /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|\d)/.test(word)
    )
}
/** These say what to do with a sentence, or say no. They are never handed on. */
const settled = new Set(['refuse', 'hello', 'help', 'hint', 'goal', 'budget', 'setup', 'purchase'])
const planning = /^(?:make|give|help|suggest|plan|tell)\b|\b(?:tips?|ideas?|advice)\b/

/** "The last 999 years" and "May 1700" begin before there can be an entry. */
const within = (date) => (date < firstDay ? firstDay : date > lastDay ? lastDay : date)
function inReach(scope) {
  const near = { ...scope }
  for (const key of ['from', 'to', 'point']) if (near[key]) near[key] = within(near[key])
  if (near.base) near.base = inReach(near.base)
  return near
}

/**
 * `{ topic, scope, sure }`. `beyond` says that rules cannot answer this at all. A question that is only not `sure`
 * has an answer that may miss the point, so the AI is asked first when it can be.
 */
function understand(question, before, db, today) {
  const { scope, ...rest } = byRules(question, before, db, today)
  const found = { ...rest, scope: inReach(scope) }
  const s = tidy(question)
  const open = beyond.some((pattern) => pattern.test(s))
  // "How can I spend less" has the words of "can I spend 5,000", but no price.
  const priceless = found.topic === 'purchase' && !found.scope.cost && open
  if (settled.has(found.topic) && !found.vague && !priceless) return found
  if (['entries', 'bills'].includes(found.topic))
    return planning.test(s) ? { ...found, sure: false, beyond: true } : found
  const aside = before?.topic === 'open' && more.test(s) && s.split(' ').length <= 8
  if (found.vague || aside || open || found.topic === 'open') return { ...found, sure: false, beyond: true }
  if (!found.sure || found.searched || isPlain(question, db, today)) return found
  // A period alone does not make "who won the match yesterday" a question about money.
  return { ...found, sure: false, topic: found.loose ? 'unclear' : found.topic }
}
/** Words that go on about an answer that was just given. "This month" does not. */
const more =
  /^(?:why|how|how so|more|explain|really|are you sure|go on|such as|like what|what else|tell me more|and|but|ok|okay)[?.! ]*$|\b(?:it|that|those|these|them|more ideas|another)\b|\bthis\b(?! (?:month|week|year))/

const thisMonth = (today) => ({
  from: datePart(today) + '-01',
  to: today,
  unit: 'month',
  period: nameMonth(datePart(today), today),
})

module.exports = { understand, thisMonth, clean }

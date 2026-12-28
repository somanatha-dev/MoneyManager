import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Icon } from '../../components/icons.jsx'
import { IconButton } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { Field } from '../../components/fields.jsx'
import { dayOf, label, money, sum, uid, expenses, summary, effective } from '../../domain/model.js'
import { rule, fullDate } from '../../domain/bills.js'
import { compare } from './answers.js'
import { Answer, History } from './Chat.jsx'
import { Describe, Proposal } from './Proposals.jsx'
import {
  keyword,
  month,
  next,
  pattern,
  projection,
  scenarios,
  start,
  suggestion,
  today,
} from './sample.js'

export function Bar() {
  const { assist: a, navigate, changePrefs } = useApp()
  const band = useRef(null)
  useLayoutEffect(() => {
    const node = band.current
    const header = node.nextElementSibling
    const main = header.nextElementSibling
    function size() {
      header.style.setProperty('--sample-bar', node.offsetHeight + 'px')
      main.style.setProperty('--sample-chrome', node.offsetHeight + header.offsetHeight + 'px')
    }
    const observer = new ResizeObserver(size)
    observer.observe(node)
    observer.observe(header)
    size()
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={band} className="ai-band">
      <div className="shell">
        <button onClick={() => a.panel('settings')} aria-label="AI preview · Sample data settings">
          <i />
          AI preview · Sample data <Icon name="down" size={14} />
        </button>
        <span>27 Dec 2026 · 9:30 pm IST</span>
        {a.active && !a.chat ? (
          <button className="ai-ask" aria-label="Ask Your Finances" onClick={() => navigate('Ask')}>
            Ask<span> Your Finances</span>
            <Icon name="out" size={15} />
          </button>
        ) : !a.active ? (
          <button
            className="ai-ask"
            onClick={() => changePrefs({ assistance: true })}
            aria-label="Enable assistance"
          >
            Enable<span> assistance</span>
          </button>
        ) : (
          <button
            className="ai-ask"
            aria-label="Hide amounts"
            onClick={() => changePrefs({ hidden: true })}
          >
            Hide<span> amounts</span>
          </button>
        )}
        <button onClick={a.exit}>Exit</button>
      </div>
    </div>
  )
}
function Settings() {
  const { assist: a, prefs, changePrefs, db, open, toggleTheme } = useApp()
  const [pending, confirm] = useState(''),
    [scenario, choose] = useState(a.scenario)
  const options = {
    assistance: 'Assistance',
    categoryHints: 'Category suggestions',
    insights: 'Home observations',
    recurring: 'Recurring suggestions',
  }
  return (
    <div className="form ai-form">
      <p>
        Fictional ledger · 27 Dec 2026, 9:30 pm IST. Scripted English answers only. Edits, messages,
        drafts and rules live in memory until you exit, reset or refresh.
      </p>
      <div className="buttons">
        <button className="btn secondary" onClick={a.exit}>
          Leave preview
        </button>
        <button className="btn secondary" onClick={toggleTheme}>
          Use {prefs.theme === 'dark' ? 'light' : 'dark'} theme
        </button>
      </div>
      <button className="text-button" onClick={() => changePrefs({ hidden: true })}>
        Hide amounts and conversations · Alt + H
      </button>
      {a.active && (
        <button className="btn primary" onClick={() => a.panel('setup')}>
          Set up from a sentence
        </button>
      )}
      {Object.entries(options).map(([key, title]) => (
        <label key={key} className="ai-setting">
          {title}
          <input
            type="checkbox"
            disabled={!a.active && key !== 'assistance'}
            checked={prefs[key]}
            onChange={(e) => changePrefs({ [key]: e.target.checked })}
          />
        </label>
      ))}
      <h3>Remembered categories</h3>
      {!Object.keys(a.rules).length && (
        <small>Correct a suggestion on an entry to remember it here.</small>
      )}
      {Object.entries(a.rules).map(([term, id]) => (
        <div className="ai-setup" key={term}>
          <Field label={term}>
            <select value={id} onChange={(e) => a.setRules({ ...a.rules, [term]: e.target.value })}>
              {db.cats
                .filter((c) => !c.archived || c.id === id)
                .map((c) => (
                  <option key={c.id} disabled={c.archived} value={c.id}>
                    {c.name}
                    {c.archived ? ' · inactive' : ''}
                  </option>
                ))}
            </select>
          </Field>
          <button
            onClick={() => {
              const copy = { ...a.rules }
              delete copy[term]
              a.setRules(copy)
            }}
          >
            Remove
          </button>
        </div>
      ))}
      {['search', 'custom', 'categories', 'reminder'].map((kind, i) => (
        <button key={kind} className="choice" onClick={() => open(kind)}>
          {['Search entries', 'Customise Home', 'Manage categories', 'Nightly review'][i]}{' '}
          <Icon name="right" />
        </button>
      ))}
      <Field label="Sample scenario">
        <select
          value={scenario}
          onChange={(e) => {
            choose(e.target.value)
            confirm('')
          }}
        >
          {scenarios.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <small>
        Reset replaces this preview with the selected scenario. Your other workspaces stay unchanged.
      </small>
      {pending ? (
        <>
          <p>
            {pending === 'reset'
              ? 'Discard preview changes and open ' + scenario + '?'
              : 'Delete all conversations and drafts?'}
          </p>
          <div className="buttons">
            <button className="btn secondary" onClick={() => confirm('')}>
              Cancel
            </button>
            <button
              className="btn primary"
              onClick={() => {
                if (pending === 'reset') a.reset(scenario)
                else {
                  a.chats.clear()
                  confirm('')
                }
              }}
            >
              {pending === 'reset' ? 'Confirm reset' : 'Confirm clear'}
            </button>
          </div>
        </>
      ) : (
        <div className="buttons">
          <button className="btn secondary" onClick={() => confirm('history')}>
            Clear history
          </button>
          <button className="btn secondary" onClick={() => confirm('reset')}>
            Reset preview
          </button>
        </div>
      )}
    </div>
  )
}
export function Suggestion({ note, cat, select }) {
  const { assist: a, db } = useApp()
  const [result, show] = useState(null)
  const ref = useRef(null)
  const term = keyword(note)
  useEffect(() => {
    if (!ref.current || !result || result.term !== term) return
    const bar = ref.current.closest('form')?.querySelector('.entry-buttons')
    if (bar && ref.current.getBoundingClientRect().bottom > bar.getBoundingClientRect().top)
      ref.current.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [result, term])
  useEffect(() => {
    if (!term || note === '') return
    const timer = setTimeout(() => show({ term, note, hint: suggestion(note, db, a.rules) }), 300)
    return () => clearTimeout(timer)
  }, [note, term, db, a.rules, cat])
  if (!term || result?.note !== note || !result.hint) return null
  const { source, cat: id } = result.hint,
    category = db.cats.find((c) => c.id === id)
  const correction = cat && id && cat !== id
  return (
    <div ref={ref} className="ai-suggestion" role="status">
      <small>
        {source}
        {category ? ' · ' + category.name : ''}
      </small>
      {correction ? (
        <div className="ai-follow">
          <button type="button" onClick={() => show(null)}>
            Just this time
          </button>
          <button type="button" onClick={() => a.setRules({ ...a.rules, [term]: cat })}>
            Remember for {term}
          </button>
        </div>
      ) : category && !cat ? (
        <button className="text-button" type="button" onClick={() => select(category)}>
          Use {category.name}
        </button>
      ) : null}
    </div>
  )
}
function repeatProposal(hits) {
  const r = hits.at(-1)
  return {
    kind: 'bills',
    rows: [
      {
        ...rule(),
        name: r.note,
        amount: r.amount,
        start: dayOf(next, +r.date.slice(-2)),
        cat: r.cat,
        level: r.level,
      },
    ],
  }
}
function insight(db, items, recurring) {
  const data = summary(db, start, today),
    repeat = pattern(db)
  const electricity = db.rows.find(
    (r) =>
      r.bill &&
      db.bills.find(
        (b) => b.group === r.bill.group && b.template === 0 && b.amount && r.amount > b.amount
      )
  )
  const soon = items.filter((i) => i.due < next + '-01')
  const result = []
  if (electricity) {
    const b = db.bills.find(
      (b) =>
        b.group === electricity.bill.group &&
        b.template === 0 &&
        b.amount &&
        electricity.amount > b.amount
    )
    result.push({
      id: electricity.id,
      text:
        label(electricity.date) +
        ' · Electricity was ' +
        money(electricity.amount - b.amount) +
        ' above the ' +
        money(b.amount) +
        ' estimate.',
      rows: [electricity],
    })
  }
  if (data.budget != null && data.expense && data.left <= data.budget * 0.1)
    result.push({
      id: 'budget',
      text:
        '1–27 Dec · ' +
        money(Math.abs(data.left)) +
        (data.left < 0 ? ' over your limit.' : ' left for the last four days.'),
      rows: expenses(data.rows),
    })
  if (soon.length && soon[0].due <= today)
    result.push({
      id: 'due',
      text:
        fullDate(soon[0].due) +
        ' · ' +
        soon[0].b.name +
        ' is still unpaid. Review upcoming commitments.',
      bills: soon,
    })
  const change = compare(db).groups[0]
  if (change?.diff)
    result.push({
      id: 'change',
      text:
        '1–27 Dec · ' +
        change.name +
        ' spending is ' +
        money(Math.abs(change.diff)) +
        (change.diff > 0 ? ' higher' : ' lower') +
        ' than 1–27 Nov.',
      rows: change.now,
      prior: change.then,
    })
  if (recurring && repeat.length)
    result.push({
      id: 'repeat',
      rows: repeat,
      text:
        repeat[0].note +
        ' appeared monthly from ' +
        label(repeat[0].date) +
        ' to ' +
        label(repeat[2].date) +
        '.',
    })
  if (soon.length && soon[0].due > today)
    result.push({
      id: 'upcoming',
      bills: soon,
      text:
        'Through 31 Dec · ' +
        money(sum(soon.filter((i) => i.amount && !i.estimate))) +
        ' in known bills still due. Check your cash before payday.',
    })
  return result
}
export function Observation({ bill = false }) {
  const { db, items, month: period, prefs, assist: a } = useApp()
  const [undo, setUndo] = useState('')
  if (!bill && (!prefs.showInsights || !prefs.insights || period !== month)) return null
  const info = insight(db, items, prefs.recurring).find(
    (i) => (!bill || i.id === 'repeat') && !a.dismissed.includes(i.id)
  )
  if (undo && a.dismissed.includes(undo))
    return (
      <button
        className="text-button"
        onClick={() => {
          a.dismiss(a.dismissed.filter((v) => v !== undo))
          setUndo('')
        }}
      >
        Suggestion dismissed · Undo
      </button>
    )
  if (!info) return null
  return (
    <div className="ai-observation">
      <Icon name={bill ? 'calendar' : 'chart'} />
      <button
        onClick={() =>
          a.panel('rows', {
            ...info,
            title: info.id === 'repeat' ? 'Possible repeat' : 'Behind this change',
            observation: true,
          })
        }
      >
        {info.text} <b>{bill ? 'Review repeat' : 'See why'} ↗</b>
      </button>
      <IconButton
        label="Dismiss suggestion"
        icon="close"
        onClick={() => {
          a.dismiss([...a.dismissed, info.id])
          setUndo(info.id)
        }}
      />
    </div>
  )
}
export function BillTools() {
  const { assist: a } = useApp()
  return (
    <>
      <button className="text-button" onClick={() => a.panel('bills')}>
        Describe bills <Icon name="arrow" />
      </button>
      <Observation bill />
    </>
  )
}
export function PlanTools() {
  const { assist: a, db } = useApp()
  const budget = effective(db.plans, next)
  const scenario = db.scenario
  const remaining =
    scenario && projection(db, summary(db, start, today).cash, scenario.price, scenario.saving)
  return (
    <section className="panel plan-panel ai-plans">
      <h2>Try a plan</h2>
      {['budget', 'goal', 'purchase'].map((kind, i) => (
        <button
          key={kind}
          className="plan-action"
          onClick={() =>
            a.panel('proposal', {
              id: uid(),
              proposal: {
                kind,
                ...(scenario && kind === 'purchase'
                  ? { amount: String(scenario.price / 100), saving: String(scenario.saving / 100) }
                  : {}),
              },
            })
          }
        >
          <Icon name={['calendar', 'target', 'wallet'][i]} />
          <span>
            {['Next month’s budget', 'New savings goal', 'Before payday'][i]}
            <small>
              {
                [
                  budget.budget == null ? 'Set a January limit' : money(budget.budget) + ' limit',
                  'Estimate monthly contributions',
                  remaining
                    ? money(remaining.left) + ' projected after ' + money(scenario.price)
                    : 'Check a purchase',
                ][i]
              }
            </small>
          </span>
          <Icon name="right" />
        </button>
      ))}
      {(db.goals || []).map((g) => (
        <p key={g.id}>
          {g.title} · {money(g.saved)} of {money(g.target)} · {money(g.payment)} monthly ·{' '}
          {Math.ceil((g.target - g.saved) / g.payment)} contributions
        </p>
      ))}
      {db.setup && (
        <p>
          January ·{' '}
          {Object.entries(db.setup)
            .filter(([, v]) => v != null)
            .map(([k, v]) => k + ' ' + money(v))
            .join(' · ')}
        </p>
      )}
      <button className="text-button" onClick={() => a.panel('setup')}>
        Set up from a sentence
      </button>
    </section>
  )
}

function Evidence({ modal: m }) {
  const { assist: a, open, navigate, close, db } = useApp()
  const rows = m.rows || []
  const live = rows.map((r) => db.rows.find((t) => t.id === r.id)).filter(Boolean)
  const title = m.text || m.title
  const isRepeat = m.id === 'repeat'
  return (
    <div className="form ai-form">
      {m.text && <p>{m.text}</p>}
      {m.bills ? (
        <Answer answer={{ bills: m.bills, text: 'Unpaid bills' }} />
      ) : (
        <>
          <strong>
            {rows.length} {rows.length === 1 ? 'entry' : 'entries'} · {money(sum(rows))}
          </strong>
          {live.length !== rows.length || sum(live) !== sum(rows) ? (
            <p>Records have changed since this reply. Retry the question to refresh the evidence.</p>
          ) : (
            <Entries rows={live} dated />
          )}
          {m.prior && (
            <>
              <h3>Earlier period · {money(sum(m.prior))}</h3>
              <Entries rows={m.prior} dated />
            </>
          )}
        </>
      )}
      {isRepeat && (
        <>
          <button
            className="btn primary"
            onClick={() => a.panel('proposal', { proposal: repeatProposal(rows), id: uid() })}
          >
            Review schedule
          </button>
          <button
            className="text-button"
            onClick={() => {
              a.dismiss([...a.dismissed, 'repeat'])
              close()
            }}
          >
            Not recurring
          </button>
        </>
      )}
      {m.observation && (
        <button
          className="text-button"
          onClick={() =>
            navigate('Ask', {
              title,
              ids: rows.map((r) => r.id),
              previousIds: m.prior?.map((r) => r.id),
              bills: m.bills,
              observation: m.id,
              from: start,
              to: today,
            })
          }
        >
          Ask about this <Icon name="out" />
        </button>
      )}
      {m.bills && (
        <button className="text-button" onClick={() => open('cash')}>
          Check cash balance
        </button>
      )}
    </div>
  )
}
export function PreviewDialog({ modal: m, back }) {
  const { db } = useApp()
  const title =
    m.title ||
    {
      settings: 'AI preview settings',
      history: 'Chat history',
      setup: 'Start with a sentence',
      bills: 'Describe bills',
      entries: 'Describe entries',
      review: 'Monthly review',
      stale: 'Schedule changed',
    }[m.view] ||
    {
      goal: 'Savings goal',
      purchase: 'Before payday',
      setup: 'Review starting plan',
      entries: 'Review entries',
      budget: 'January budget',
      bills: 'Review bills',
    }[m.proposal?.kind]
  return (
    <Dialog title={title} back={back}>
      {m.view === 'settings' ? (
        <Settings />
      ) : m.view === 'history' ? (
        <History />
      ) : m.view === 'review' ? (
        <Answer answer={compare(db, m.to, true, db.goals)} />
      ) : m.view === 'rows' ? (
        <Evidence modal={m} />
      ) : m.view === 'proposal' ? (
        <Proposal modal={m} />
      ) : m.view === 'stale' ? (
        <p>Ask again for the latest unpaid dates.</p>
      ) : (
        <Describe kind={m.view} />
      )}
    </Dialog>
  )
}

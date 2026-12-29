import { useMemo } from 'react'
import { asScope } from '../../domain/filters.js'
import { nameSpan } from '../../domain/language.js'
import { datePart, lastDay, uid } from '../../domain/model.js'
import { billFrom } from '../../domain/repeats.js'
import { toRemember } from '../../domain/suggest.js'
import { Answer } from './Answer.jsx'
import { LazySheet } from './parts.jsx'
import { Remember } from './Remember.jsx'
import { AIOffer, AIStatus, IconHelp, Insights, Noticed } from './ai.jsx'
import { DayHints, SearchHelp } from './hints.jsx'
import { BillTools, DescribeButton, Guess, Observation, PlanTools } from './tools.jsx'
import { aiState, chipsOf, copyOf, ledes, questionsFor, without } from './words.js'
import './assistant.css'

const aboutSelection = ['Explain this selection', 'Where did most of it go?', 'Compare this with the time before']

/** What the chat page says and does. */
export function chatView(chats, { isOld, state }, { db, today }) {
  const { thread } = chats
  const selected = thread.scope.label || thread.scope.ids
  const ai = state === 'on'
  const { first, more } = questionsFor(db, today, ai)
  const loading = thread.loading && !thread.messages.length
  return {
    Answer,
    placeholder: ai ? 'Ask anything about your money' : 'Ask about your money',
    status: state && <AIStatus />,
    longest: 600,
    noted: 'Noted. Thank you.',
    intro: selected
      ? {
          title: 'What would you like to understand?',
          lede: 'About what you had on the screen.',
          first: aboutSelection,
        }
      : {
          title: 'What would you like to know?',
          lede: ai ? ledes.on : 'Answers come from your own entries. You can also describe an expense or a bill here.',
          ...{ first, more, foot: <AIOffer /> },
        },
    chips: chipsOf(thread.scope, db, today).map(({ label, drop }) => ({
      label,
      remove: () => chats.patch({ scope: without(thread.scope, drop) }),
    })),
    above:
      loading || thread.problem || thread.more ? (
        <div className="ai-above">
          {loading && <p role="status">Opening the chat…</p>}
          {thread.problem && <p role="alert">{thread.problem}</p>}
          {thread.more && !loading && (
            <button type="button" className="text-button" disabled={thread.loading} onClick={chats.earlier}>
              Earlier questions
            </button>
          )}
        </div>
      ) : null,
    /** A question that got no answer is asked again in its place. An answered one is asked again below. */
    send: (text, message) =>
      message?.status === 'done' ? chats.send(text, null, message.before) : chats.send(text, message),
    /** Whether AI could give another answer than the one the app worked out. */
    deeper: ({ answer }) => ai && answer && !answer.by && !answer.proposal && !answer.refused && !answer.options,
    askAI: (message) => chats.send(message.input, null, message.before, true),
    again: (message) => (message.status === 'done' ? isOld(message) && 'Refresh' : 'Retry'),
    waiting: ({ status, problem, ai: asked }) =>
      status === 'checking'
        ? asked || ai
          ? 'Working on your answer…'
          : 'Checking your entries…'
        : status === 'stopped'
          ? 'Reply stopped.'
          : problem,
    copy: ({ answer }) => copyOf(answer),
    rate: chats.rate,
  }
}

/** What the assistant adds to the pages. The server works out its answers from the entries of this account. */
export function useAssist({ info, active, chats, db, today, revision, steady }) {
  return useMemo(
    () => assistOf({ info, active, chats, db, today, revision, ...steady }),
    [info, active, chats, db, today, revision, steady]
  )
}
function assistOf({ info, active, chats, db, today, revision, open, ask, leaveChat, close }) {
  const settings = info?.settings || {}
  const panel = (view, options = {}) => open('assist', { view, ...options })
  const changedSince = (then) => then != null && then < revision
  /** Whether entries changed since figures were worked out. A prepared change is checked again in its form. */
  function isOld({ answer, revision: then }) {
    const figures = answer && !answer.proposal && ['metrics', 'groups', 'bars', 'rows', 'bills'].some((x) => answer[x])
    return !!figures && changedSince(then)
  }
  const state = aiState(info)
  const cloud = state === 'on'
  const suggests = active && settings.suggest
  return {
    ...{ info, settings, active, chats, panel, back: leaveChat, isOld, changedSince, revision, cloud, state },
    dialog: (modal, index) => <LazySheet key={modal.view + index} modal={modal} back={index > 0} />,
    home: (usual) => (active ? <Observation>{usual}</Observation> : usual),
    noticed: active && cloud && settings.observe && <Noticed />,
    plan: <PlanTools />,
    bills: active && <BillTools />,
    describe: active && <DescribeButton view="entries">Describe entries</DescribeButton>,
    describeBills: active && <DescribeButton view="bills">Describe bills</DescribeButton>,
    guess: (props) => suggests && <Guess {...props} />,
    icon: (props) => suggests && <IconHelp {...props} />,
    insights: (period) => active && <Insights {...period} />,
    /** After a category was chosen by hand: whether the same words should lead to it again. */
    suggest({ note, cat }) {
      const pattern = suggests && toRemember(db, note, cat)
      return pattern ? <Remember pattern={pattern} cat={cat} /> : null
    },
    search: (props) => active && <SearchHelp {...props} />,
    day: (day) => active && settings.observe && <DayHints day={day} />,
    activity: ({ rows, from, to, filters }) =>
      active &&
      rows.length > 0 && (
        <button
          type="button"
          className="text-button"
          onClick={() => ask('', { ...asScope(filters, rows, { from, to }), topic: 'selection', label: 'Activity' })}
        >
          Ask about these entries
        </button>
      ),
    reports: ({ period, scope }) =>
      active && (
        <div className="ai-links">
          <button
            type="button"
            className="text-button"
            onClick={() =>
              ask('Explain this selection', {
                ...{ topic: 'selection', label: 'Reports', types: ['expense'] },
                ...{ from: period.from, to: period.to },
                ...scope,
              })
            }
          >
            Explain this spending
          </button>
          {period.from.endsWith('-01') && period.from.slice(0, 7) === period.to.slice(0, 7) && (
            <button
              type="button"
              className="text-button"
              onClick={() => ask('Monthly review of ' + nameSpan(period.from, lastDay(datePart(period.to)), today))}
            >
              Monthly review
            </button>
          )}
        </div>
      ),
    /** Payments that came back by themselves become a bill to check, with the next date after the last one. */
    schedule: (repeat) =>
      panel('proposal', {
        proposal: { kind: 'bills', draft: { bills: [{ ...billFrom(repeat), id: uid(), unsaid: [] }] } },
      }),
    decline(repeat) {
      chats.dismiss(repeat.key)
      close()
    },
  }
}

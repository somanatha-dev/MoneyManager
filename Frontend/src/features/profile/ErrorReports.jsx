// What broke in somebody's app. Only the super admin sees any of this.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { CardHead } from '../../components/cards.jsx'
import { Empty } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  isTight,
  newReports,
  reportFacts,
  reportLine,
  reportText,
  reportTime,
  reportWho,
  spaceText,
} from '../../domain/reports.js'
import { CopyButton } from './CopyButton.jsx'
import { Sure } from './Sure.jsx'

/** The last list at once, and a fresh one as soon as it is here. */
function useReports() {
  const { reports } = useApp().accounts
  useEffect(() => void reports.load(), [reports])
  return useSyncExternalStore(reports.subscribe, reports.get)
}

const tones = { new: ' warn', seen: '', solved: ' good' }
function Row({ report }) {
  const { open, today } = useApp()
  const { id, state, last } = report
  return (
    <div className="row">
      <button type="button" className="row-main" onClick={() => open('report', { id })}>
        <span className={'tile' + tones[state]}>
          <Icon name={state === 'solved' ? 'check' : 'alert'} />
        </span>
        <span className="row-text">
          <strong>{reportWho(report)}</strong>
          <small>{reportLine(report)}</small>
          <small>
            {state === 'new' && <b>New, </b>}
            {state === 'solved' && 'Solved, '}
            {reportTime(last, today)}
          </small>
        </span>
        <Icon name="right" size={19} />
      </button>
    </div>
  )
}

function Space({ space }) {
  const tight = isTight(space)
  const part = Math.min(100, Math.max(1, Math.round((space.used / space.most) * 100)))
  return (
    <div className={'space' + (tight ? ' tight' : '')}>
      <p>
        <strong>Database</strong>
        <span>{spaceText(space)}</span>
      </p>
      <span className="space-bar" role="img" aria-label={part + ' percent full'}>
        <i style={{ width: part + '%' }} />
      </span>
      {tight && <p>When it is full, nobody can save any more. DEPLOY.md says what to do.</p>}
    </div>
  )
}

const listed = 3
const calm = 'Nothing has gone wrong so far.'

export function ReportsCard() {
  const { open } = useApp()
  const { list, space, problem } = useReports()
  const fresh = newReports(list)
  return (
    <section className="card profile-reports">
      <CardHead title="Error reports">
        {fresh > 0 && <span className="tag warn">{fresh} new</span>}
        <button type="button" className="text-button" onClick={() => open('reports')}>
          {list?.length > listed ? 'See all ' + list.length : 'Open'}
        </button>
      </CardHead>
      {list?.slice(0, listed).map((report) => (
        <Row key={report.id} report={report} />
      ))}
      {!list?.length && <p className="sub">{list ? calm : problem || 'Looking it up'}</p>}
      {space && isTight(space) && <Space space={space} />}
    </section>
  )
}

export function ErrorReports() {
  const { list, space, problem } = useReports()
  return (
    <div className="form">
      <p className="sub">What broke in an app, and for whom. It never says anything about money. Kept for 90 days.</p>
      <FormError>{problem}</FormError>
      {!!list?.length && (
        <div>
          {list.map((report) => (
            <Row key={report.id} report={report} />
          ))}
        </div>
      )}
      {list && !list.length && <Empty icon="check">{calm}</Empty>}
      {!list && !problem && <p role="status">Looking it up</p>}
      {space && <Space space={space} />}
    </div>
  )
}

export function ErrorReport({ modal }) {
  const { accounts, today, close, setToast } = useApp()
  const { reports } = accounts
  const known = useSyncExternalStore(reports.subscribe, reports.get).list?.find(({ id }) => id === modal.id)
  const [report, setReport] = useState(null)
  const [asked, ask] = useState(false)
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => {
    let here = true
    reports.read(known ?? { id: modal.id }).then(
      (found) => here && setReport(found),
      (error) => here && setMessage(error.message)
    )
    return () => void (here = false)
    // Once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const finish = (task, words) =>
    run(async () => {
      await task(report)
      setToast({ message: words })
      close()
    })
  if (!report)
    return (
      <div className="form">
        <FormError>{message}</FormError>
        {!message && <p role="status">Looking it up</p>}
      </div>
    )
  return (
    <div className="form">
      {report.note && (
        <blockquote className="report-note">
          <p>{report.note}</p>
          <footer>{reportWho(report)}</footer>
        </blockquote>
      )}
      <dl className="facts">
        {reportFacts(report, today).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {report.place.length > 0 && (
        <details className="steps">
          <summary>The way to the mistake</summary>
          <ol>
            {report.place.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </details>
      )}
      <FormError>{message}</FormError>
      <CopyButton className="btn" text={reportText(report, today)}>
        Copy for whoever repairs it
      </CopyButton>
      {asked ? (
        <Sure
          text="Delete this report? It cannot be brought back."
          words={['Yes, delete', 'Deleting']}
          {...{ busy, no: () => ask(false), yes: () => finish(reports.remove, 'The report is deleted.') }}
        />
      ) : (
        <div className="buttons">
          <button type="button" className="btn danger" onClick={() => ask(true)}>
            Delete
          </button>
          {report.state !== 'solved' && (
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => finish(reports.solve, 'Solved. If it comes back, you hear about it again.')}
            >
              Solved
            </button>
          )}
        </div>
      )}
    </div>
  )
}

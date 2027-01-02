import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { countName, countPromise } from '../../domain/counted.js'
import { historyName, historyText, privacy, reportsPromise } from '../../domain/privacy.js'
import { CountSwitch } from './Counted.jsx'

/** What is kept, who sees it, and how to leave. */
export function Privacy() {
  const { prefs, changePrefs, open, control } = useApp()
  const isSent = prefs.reports !== false
  return (
    <div className="form">
      {privacy.map(({ icon, title, text }) => (
        <section className="promise" key={title}>
          <span className="tile">
            <Icon name={icon} />
          </span>
          <div>
            <h3 className="heading small">{title}</h3>
            <p>{text}</p>
          </div>
        </section>
      ))}
      <button type="button" className="choice" onClick={() => open('history', { mine: true })}>
        <span className="row-text">
          {historyName}
          <small>{historyText}</small>
        </span>
        <Icon name="right" />
      </button>
      <div className="choice">
        <span className="row-text">
          Send error reports
          <small>{reportsPromise}</small>
        </span>
        <Switch on={isSent} label="Send error reports" change={() => changePrefs({ reports: !isSent })} />
      </div>
      {/* The super admin is not one of those who are counted. */}
      {!control && (
        <div className="choice">
          <span className="row-text">
            {countName}
            <small>{countPromise}</small>
          </span>
          <CountSwitch />
        </div>
      )}
    </div>
  )
}

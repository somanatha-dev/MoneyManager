import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { privacy, reportsPromise } from '../../domain/privacy.js'

/** What is kept, who sees it, and how to leave. */
export function Privacy() {
  const { prefs, changePrefs } = useApp()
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
      <div className="choice">
        <span className="row-text">
          Send error reports
          <small>{reportsPromise}</small>
        </span>
        <Switch on={isSent} label="Send error reports" change={() => changePrefs({ reports: !isSent })} />
      </div>
    </div>
  )
}

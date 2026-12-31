import { Icon } from '../../components/icons.jsx'
import { healthRows, healthTitle } from '../../domain/control.js'
import { ReportsCard, Space } from '../profile/ErrorReports.jsx'
import { useReports } from '../profile/useReports.js'
import { ControlHead } from './ControlHead.jsx'

/** Whether everything works, and what broke. It never says what anybody did. */
export function Health() {
  const state = useReports()
  const { server, space } = state
  return (
    <>
      <ControlHead title="Health">{healthTitle(state) || 'Looking it up'}</ControlHead>
      <section className="card control-now">
        <h2 className="heading">Right now</h2>
        {server ? (
          healthRows(server).map(({ icon, name, text, tone }) => (
            <div className="row" key={name}>
              <span className={'tile ' + tone}>
                <Icon name={icon} />
              </span>
              <span className="row-text">
                <strong>{name}</strong>
                <small>{text}</small>
              </span>
            </div>
          ))
        ) : (
          <p className="sub">{state.problem || 'Looking it up'}</p>
        )}
        {space && <Space space={space} />}
      </section>
      <ReportsCard />
    </>
  )
}

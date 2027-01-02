// Whether it may be counted which parts of the app somebody uses. Without an answer nothing is.
import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { countAnswered, countName, countNo, countText, countTitle, countYes, isAsked } from '../../domain/counted.js'

/** On top of Home, once. It asks nothing of somebody who has only just begun. */
export function CountCard() {
  const { prefs, changePrefs, setToast, open, accounts, db } = useApp()
  if (isAsked(prefs) || accounts.me.moving || !db.rows.length) return null
  const answer = (counted) => () => {
    changePrefs({ counted })
    setToast({ message: countAnswered(counted) })
  }
  return (
    <section className="wide card home-banner count-card">
      <div>
        <h2 className="heading">{countTitle}</h2>
        <p className="sub">
          {countText}{' '}
          <button type="button" className="text-button" onClick={() => open('privacy')}>
            Read more
          </button>
        </p>
      </div>
      <div className="buttons">
        <button type="button" className="btn" onClick={answer(false)}>
          {countNo}
        </button>
        <button type="button" className="btn primary" onClick={answer(true)}>
          {countYes}
        </button>
      </div>
    </section>
  )
}

export function CountSwitch() {
  const { prefs, changePrefs } = useApp()
  const on = prefs.counted === true
  return <Switch on={on} label={countName} change={() => changePrefs({ counted: !on })} />
}

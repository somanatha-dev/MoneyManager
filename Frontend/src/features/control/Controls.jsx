import { useApp } from '../../app/context.js'
import { Avatar } from '../../components/cards.jsx'
import { Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { initials } from '../../domain/people.js'
import { numbers, nowText, offChoices, offText, rulesText, rulesTitle, switches } from '../../domain/rules.js'
import { ControlHead } from './ControlHead.jsx'
import { NumberRow } from './parts.jsx'
import { useRules } from './useRules.js'

/** One number: what each person has, and what everybody has together where that is limited as well. */
function Numbers({ id, state: { all, used, change } }) {
  const { name, text, most, highest, total, highestTotal } = numbers[id]
  return (
    <div className="numbers">
      <h3 className="heading small">{name}</h3>
      <p className="sub">{text}</p>
      <NumberRow
        number={id}
        name="Each account"
        value={all.most[id] ?? most}
        highest={highest}
        change={(value) => change({ number: id, most: value })}
      />
      {total && (
        <NumberRow
          number={id}
          name="All together"
          text={`${used?.[id] ?? 0} used ${nowText(id)}`}
          value={all.total[id] ?? total}
          highest={highestTotal}
          change={(value) => change({ number: id, total: value })}
        />
      )}
    </div>
  )
}

function SwitchCard({ item: { id, name, icon, text, numbers: own }, state }) {
  const { today } = useApp()
  const { all, change } = state
  const off = all.off[id]
  return (
    <section className="card control-switch" aria-label={name}>
      <div className="choice">
        <span className={'tile' + (off ? '' : ' good')}>
          <Icon name={icon} />
        </span>
        <span className="row-text">
          <strong>{name}</strong>
          <small>{off ? offText(off) : text}</small>
        </span>
        <Switch on={!off} label={name + ' for everyone'} change={() => change({ switch: id, on: !!off })} />
      </div>
      {off ? (
        <div className="chips" role="group" aria-label="Until when">
          {offChoices(today).map(({ name, until }) => (
            <button
              type="button"
              className="chip"
              key={name}
              aria-pressed={off.until === until}
              onClick={() => off.until !== until && change({ switch: id, on: false, ...(until ? { until } : {}) })}
            >
              {name}
            </button>
          ))}
        </div>
      ) : (
        own.map((number) => <Numbers key={number} id={number} state={state} />)
      )}
    </section>
  )
}

/** Those who do not have what everyone has. */
function Different({ own }) {
  const { accounts, today, open } = useApp()
  const people = accounts.people.filter((person) => !person.erasedOn && rulesText(own[person.id], today))
  return (
    <section className="card people-list" aria-label="Different for some">
      <h2 className="heading">Different for some</h2>
      {people.map((person) => (
        <div className="row person" key={person.id}>
          <button type="button" className="row-main" onClick={() => open('personRules', { id: person.id })}>
            <Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />
            <span className="row-text">
              <strong>{person.name}</strong>
              <small>{rulesText(own[person.id], today)}</small>
            </span>
            <Icon name="right" size={19} />
          </button>
        </div>
      ))}
      {!people.length && (
        <p className="sub">Everybody has the same. To change it for one person, open them under People.</p>
      )}
    </section>
  )
}

/** What people can use, and how often. What they do with it is not here, and nowhere else. */
export function Controls() {
  const { today, open } = useApp()
  const state = useRules()
  return (
    <>
      <ControlHead title="Controls">{rulesTitle(state.all, today) || state.problem || 'Looking it up'}</ControlHead>
      {state.all && (
        <>
          <div className="control-column">
            {switches.map((item) => (
              <SwitchCard key={item.id} item={item} state={state} />
            ))}
          </div>
          <div className="control-column">
            <Different own={state.own} />
            <p className="privacy-note">
              <Icon name="wallet" size={21} />
              <span>Saving entries and the backup can never be switched off or limited.</span>
            </p>
            <button type="button" className="btn large" onClick={() => open('history')}>
              <Icon name="clock" />
              Changes
            </button>
          </div>
        </>
      )}
    </>
  )
}

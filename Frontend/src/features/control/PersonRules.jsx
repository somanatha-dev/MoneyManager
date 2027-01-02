import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { firstName } from '../../domain/people.js'
import { current, hasRules, numbers, offText, switches, usedText } from '../../domain/rules.js'
import { NumberRow } from './parts.jsx'
import { useRules } from './useRules.js'

/** What one person can use, and how often. It begins with what everyone has. */
export function PersonRules({ modal: { id } }) {
  const { accounts, today, error } = useApp()
  const { all, own, usedBy, problem, change, same } = useRules(id)
  const person = accounts.people.find((item) => item.id === id)
  if (!person || !all || !own[id] || !usedBy[id])
    return <p role="status">{person ? problem || 'Looking it up' : 'This account is gone.'}</p>
  const mine = current(own[id], today)
  const name = firstName(person.name)
  return (
    <div className="form person-rules">
      <p className="sub">Only for {name}. Whatever you leave alone stays as it is for everyone.</p>
      <FormError>{error}</FormError>
      {switches.map((item) => {
        const off = mine.off[item.id]
        const text = off ? offText(off) : all.off[item.id] ? 'Off for everyone right now' : 'On'
        return (
          <section key={item.id} aria-label={item.name}>
            <div className="choice">
              <span className="row-text">
                <strong>{item.name}</strong>
                <small>{text}</small>
              </span>
              <Switch
                on={!off}
                label={`${item.name} for ${name}`}
                change={() => change({ switch: item.id, on: !!off })}
              />
            </div>
            {!off &&
              item.numbers.map((number) => {
                const value = mine.most[number] ?? all.most[number] ?? numbers[number].most
                return (
                  <NumberRow
                    key={number}
                    number={number}
                    name={numbers[number].name}
                    text={usedText(number, usedBy[id][number] ?? 0, value)}
                    value={value}
                    highest={numbers[number].highest}
                    change={(most) => change({ number, most })}
                  />
                )
              })}
          </section>
        )
      })}
      {hasRules(mine) && (
        <button type="button" className="btn large" onClick={same}>
          Same as everyone
        </button>
      )}
    </div>
  )
}

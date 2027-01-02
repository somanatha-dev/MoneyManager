import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Segments } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { firstName } from '../../domain/people.js'
import { kinds, lockHint, longestWords, stopChoices, stopNotes, stoppedToast } from '../../domain/stopped.js'

const names = { suspended: 'Suspend', locked: 'Lock' }

/** Keeps somebody out for a while. For one who is suspended already it changes the day and the reason. */
export function StopForm({ modal }) {
  const { accounts, today, close, setToast } = useApp()
  const person = accounts.people.find((item) => item.id === modal.id)
  const before = person?.stopped
  const choices = stopChoices(today)
  const [kind, setKind] = useState(kinds[0])
  const [until, setUntil] = useState(before ? before.until : choices[1].until)
  const [words, setWords] = useState(before?.words ?? '')
  const { busy, message, run } = useTask()
  if (!person) return <p>This account is gone.</p>
  const name = firstName(person.name)
  const isLock = kind === 'locked'
  const hint = isLock && lockHint(person)
  // The day that was chosen before may be none of these.
  const days = choices.some((choice) => choice.until === until)
    ? choices
    : [{ name: 'As it is', until: before?.until }, ...choices]
  function submit(event) {
    event.preventDefault()
    const body = isLock ? { kind } : { kind, words: words.trim(), ...(until ? { until } : {}) }
    run(async () => {
      await accounts.stop(person, body)
      setToast({ message: stoppedToast(person.name, body) })
      close()
    })
  }
  return (
    <form className="form" noValidate onSubmit={submit}>
      <Segments
        label="What to do"
        values={kinds.map((key) => names[key])}
        value={names[kind]}
        select={(name) => setKind(kinds.find((key) => names[key] === name))}
      />
      <p className="sub">{stopNotes(person.name)[kind]}</p>
      {!isLock && (
        <>
          <div className="field">
            <span className="field-name">For how long</span>
            <div className="chips" role="group" aria-label="For how long">
              {days.map((choice) => (
                <button
                  type="button"
                  className="chip"
                  key={choice.name}
                  aria-pressed={choice.until === until}
                  onClick={() => setUntil(choice.until)}
                >
                  {choice.name}
                </button>
              ))}
            </div>
          </div>
          <Field label="What they read" hint="Say why, in friendly words. You can leave it empty.">
            <textarea
              rows={3}
              maxLength={longestWords}
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
          </Field>
        </>
      )}
      {hint && (
        <p className="note">
          <Icon name="info" size={18} />
          <span>{hint}</span>
        </p>
      )}
      <FormError>{message}</FormError>
      <button className="btn primary large" disabled={busy}>
        <Icon name={isLock ? 'lock' : 'pause'} />
        {busy ? 'Saving' : before?.kind === kind ? 'Save' : `${names[kind]} ${isLock ? 'the account of ' : ''}${name}`}
      </button>
    </form>
  )
}

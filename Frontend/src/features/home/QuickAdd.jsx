import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { AskButton } from '../../components/PageHead.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  categoryLook,
  exactCategory,
  matchCategories,
  newCategory,
  parseQuick,
  withCategory,
} from '../../domain/categories.js'
import { entryCommand } from '../../domain/commands.js'
import { changeEntry, levels, parseAmount, uid } from '../../domain/model.js'

// "450 toys" on one line: the amount, the category and, when it is new, its icon.
export function QuickAdd() {
  const { db, today, time, fmt, save, prefs } = useApp()
  const [text, setText] = useState('')
  const [level, setLevel] = useState(null)
  const [id, renew] = useState(uid)
  const [nag, setNag] = useState(false)
  const { amount, words } = parseQuick(text)
  const known = words && (exactCategory(db, words) || matchCategories(db, words)[0])
  const category = known || (words ? newCategory(db, id, words) : null)
  const need = level ?? category?.level ?? 1
  const look = category && categoryLook(category)
  const value = parseAmount(amount)

  function submit(event) {
    event.preventDefault()
    if (!value || !category) return setNag(true)
    const note = known && words.toLowerCase() !== known.name.toLowerCase() ? words : ''
    const row = {
      ...{ id: uid(), type: 'expense', date: today, time, amount: value, cat: category.id, level: need },
      note: note.charAt(0).toUpperCase() + note.slice(1),
      fixed: !!category.fixed,
    }
    const command = entryCommand(row, { category: known ? null : category, allowDuplicate: true })
    if (!save(changeEntry(withCategory(db, category), row), `${category.name}, ${fmt(value)}`, command)) return
    setText('')
    setLevel(null)
    renew(uid())
  }

  return (
    <div className="quick-add">
      <form className={'quick-field' + (nag ? ' nag' : '')} onSubmit={submit} onAnimationEnd={() => setNag(false)}>
        <Icon name="plus" size={22} weight={2} />
        <input
          aria-label="Add an expense on one line"
          placeholder="Type an amount and what it was, like 450 toys"
          autoComplete="off"
          type={prefs.hidden ? 'password' : 'text'}
          maxLength={80}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {category && (
          <>
            <span className="chip">
              <span className={'quick-tile tint-' + look.tint}>
                <Icon name={look.icon} size={19} weight={2} />
              </span>
              {category.name}
              {!known && <small className="sub">new</small>}
            </span>
            <button
              type="button"
              className="chip plain"
              aria-label={'How necessary: ' + levels[need] + '. Change'}
              onClick={() => setLevel((need + 1) % 3)}
            >
              {levels[need]}
            </button>
          </>
        )}
        <button className="btn primary small" disabled={!text}>
          Save
        </button>
      </form>
      <AskButton />
    </div>
  )
}

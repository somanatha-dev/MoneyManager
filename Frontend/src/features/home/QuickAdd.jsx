import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { AskButton } from '../../components/PageHead.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  categoryLook,
  exactCategory,
  fitsAsName,
  matchCategories,
  nameFrom,
  newCategory,
  parseQuick,
  withCategory,
} from '../../domain/categories.js'
import { entryCommand } from '../../domain/commands.js'
import { changeEntry, levels, parseAmount, uid } from '../../domain/model.js'

// "450 toys" on one line: the amount, the category and, when it is new, its icon.
export function QuickAdd() {
  const { db, today, time, fmt, open, save, prefs } = useApp()
  const [text, setText] = useState('')
  const [level, setLevel] = useState(null)
  const [id, renew] = useState(uid)
  const [nag, setNag] = useState(false)
  const { amount, words } = parseQuick(text)
  const name = nameFrom(words)
  const known = words && (exactCategory(db, words) || matchCategories(db, words)[0] || matchCategories(db, name)[0])
  const category = known || (words && fitsAsName(name) ? newCategory(db, id, name) : null)
  const sentence = words.charAt(0).toUpperCase() + words.slice(1)
  const need = level ?? category?.level ?? 1
  const look = category && categoryLook(category)
  const value = parseAmount(amount)

  /** A sentence without a known word in it stays the note. Where it belongs is asked in the form. */
  function choose() {
    open('entry', { amount: value, note: sentence })
    setText('')
  }
  function submit(event) {
    event.preventDefault()
    if (!value || !words) return setNag(true)
    if (!category) return choose()
    const row = {
      ...{ id: uid(), type: 'expense', date: today, time, amount: value, cat: category.id, level: need },
      note: known && words.toLowerCase() !== known.name.toLowerCase() ? sentence : '',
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
        {words && !category && (
          <button type="button" className="chip plain" onClick={choose}>
            Choose a category
          </button>
        )}
        <button className="btn primary small" disabled={!text}>
          Save
        </button>
      </form>
      <AskButton />
    </div>
  )
}

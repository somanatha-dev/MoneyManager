import { useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { CategoryTile } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { entryCount } from '../../components/words.js'
import {
  categoryLook,
  exactCategory,
  fitsAsName,
  iconChoices,
  matchCategories,
  nameFrom,
  newCategory,
  rankCategories,
} from '../../domain/categories.js'
import { uid } from '../../domain/model.js'

function Choice({ cat, text, action, choose, icon }) {
  return (
    <button type="button" className="row" onClick={() => choose(cat)}>
      <CategoryTile cat={icon ? { ...cat, icon } : cat} />
      <span className="row-text">
        <strong>{cat.name}</strong>
        <small>{text}</small>
      </span>
      {action && <span className={'btn small ' + (action === 'New' ? '' : 'primary')}>{action}</span>}
    </button>
  )
}

// A name that is not used yet. The icon follows the name. AI or the person can choose another one.
function NewCategory({ category, choose }) {
  const { assist } = useApp()
  const [picked, setPicked] = useState({})
  const { name } = category
  // Another name needs another icon.
  const mine = picked.name === name ? picked : {}
  const icon = mine.icon || category.icon
  return (
    <div className="new-category">
      <div className="new-category-name">
        <span className={'tile big pop tint-' + category.tint} key={icon}>
          <Icon name={icon} size={33} weight={1.8} />
        </span>
        <span className="row-text">
          <strong>{category.name}</strong>
          <small>New category</small>
        </span>
      </div>
      {assist.icon({
        ...{ name, shown: icon, byItself: !mine.byHand },
        choose: (icon) => setPicked({ name, icon }),
      })}
      <div className="between">
        <span className="sub">Or use</span>
        {iconChoices(name, category.icon)
          .filter((choice) => choice !== icon)
          .slice(0, 5)
          .map((choice) => (
            <IconButton
              className="swap"
              key={choice}
              icon={choice}
              label={'Use the ' + choice + ' icon'}
              size={20}
              onClick={() => setPicked({ name, icon: choice, byHand: true })}
            />
          ))}
      </div>
      <button type="button" className="btn primary full" onClick={() => choose({ ...category, icon })}>
        Use {category.name}
      </button>
    </div>
  )
}

function Suggestions({ text, id, choose }) {
  const { assist, db } = useApp()
  if (!text.trim())
    return (
      <>
        <p className="sub">Pick one, or type something new like toys.</p>
        {rankCategories(db).map((cat) => (
          <Choice key={cat.id} cat={cat} text={entryCount(cat.count)} choose={choose} />
        ))}
      </>
    )
  const exact = exactCategory(db, text)
  const found = exact
    ? [{ ...exact, count: rankCategories(db).find((cat) => cat.id === exact.id).count }]
    : matchCategories(db, text)
  const fresh = newCategory(db, id, nameFrom(text))
  const guess = assist.guess({ text, found, choose: (cat) => choose(cat, text) })
  if (!found.length)
    return (
      <>
        {guess}
        <NewCategory key={fresh.icon + fresh.id} category={fresh} choose={choose} />
        <p className="sub" id="or-add">
          Or add it to
        </p>
        <div className="chips" role="group" aria-labelledby="or-add">
          {rankCategories(db)
            .slice(0, 5)
            .map((cat) => (
              <button type="button" className="chip" key={cat.id} onClick={() => choose(cat, text)}>
                {cat.name}
              </button>
            ))}
        </div>
      </>
    )
  // Several words say more than the category does, so they stay as the note.
  const words = /\S\s+\S/.test(text.trim()) ? text : ''
  return (
    <>
      {guess}
      {found.map((cat) => (
        <Choice
          key={cat.id}
          cat={cat}
          text={`You already have this. ${entryCount(cat.count)}`}
          action="Use it"
          choose={() => choose(cat, exact ? '' : words)}
        />
      ))}
      {!exact && <Choice cat={fresh} text="Keep it separate, with its own icon" action="New" choose={choose} />}
    </>
  )
}

// One field with two jobs: first "What was it for?", then a note once a category is chosen.
export function CategoryField({ category, note, choose, clear, setNote, typing, setTyping, nag }) {
  const { db } = useApp()
  const [text, setText] = useState('')
  const [id, renew] = useState(uid)
  const input = useRef(null)
  const look = category && categoryLook(category)

  /** `kept` are the typed words that become the note. */
  function accept(cat, kept = '') {
    // Only the stored fields travel on. Counts are worked out when they are needed.
    choose(db.cats.find((item) => item.id === cat.id) || cat)
    if (kept.trim()) setNote(kept.trim())
    setText('')
    setTyping(false)
    renew(uid())
    input.current?.blur()
  }
  function onKeyDown(event) {
    if (category || event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!text.trim()) return
      const known = exactCategory(db, text) || matchCategories(db, text)[0]
      const name = nameFrom(text)
      // A whole sentence is not made into a category by a key. The list below asks where it belongs.
      if (known || fitsAsName(name)) accept(known || newCategory(db, id, name))
    } else if (event.key === 'Escape' && typing) {
      event.preventDefault()
      setText('')
      setTyping(false)
      input.current?.blur()
    }
  }

  return (
    <div className={'what-for' + (nag ? ' nag' : '')}>
      <div className="what" data-open={typing || undefined}>
        {category && (
          <span className="token">
            <span className={'tile round tint-' + look.tint}>
              <Icon name={look.icon} size={19} weight={2} />
            </span>
            {category.name}
            <button type="button" aria-label="Choose something else" onClick={clear}>
              <Icon name="close" size={15} weight={2.2} />
            </button>
          </span>
        )}
        <input
          ref={input}
          aria-label={category ? 'Note' : 'What was it for?'}
          placeholder={category ? 'Add a note' : 'What was it for?'}
          value={category ? note : text}
          maxLength={category ? 100 : 40}
          autoComplete="off"
          onFocus={() => !category && setTyping(true)}
          onKeyDown={onKeyDown}
          onChange={(event) => (category ? setNote(event.target.value) : setText(event.target.value))}
        />
        {!category &&
          (typing ? (
            <IconButton
              icon="close"
              size={18}
              label={text ? 'Clear' : 'Back to the amount'}
              onClick={() => {
                if (text) input.current.focus()
                else setTyping(false)
                setText('')
              }}
            />
          ) : (
            <span className="tile round accent">
              <Icon name="spark" />
            </span>
          ))}
      </div>
      {typing && !category && (
        <div className="suggestions">
          <Suggestions text={text} id={id} choose={accept} />
        </div>
      )}
    </div>
  )
}

// The five categories with the most entries, so the usual ones are one tap away.
export function TopCategories({ selected, choose }) {
  const { db } = useApp()
  return (
    <div className="top-categories" role="group" aria-label="Your most used categories">
      {rankCategories(db)
        .slice(0, 5)
        .map((cat) => {
          const { icon, tint } = categoryLook(cat)
          return (
            <button
              type="button"
              key={cat.id}
              aria-pressed={cat.id === selected}
              onClick={() => choose(db.cats.find((item) => item.id === cat.id))}
            >
              <span className={'tile tint-' + tint}>
                <Icon name={icon} size={22} />
              </span>
              {cat.name}
            </button>
          )
        })}
    </div>
  )
}

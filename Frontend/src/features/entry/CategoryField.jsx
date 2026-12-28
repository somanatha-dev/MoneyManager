import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { CategoryTile } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  categoryLook,
  exactCategory,
  iconChoices,
  matchCategories,
  newCategory,
  rankCategories,
} from '../../domain/categories.js'
import { uid } from '../../domain/model.js'

const entryCount = (n) => (n === 1 ? '1 entry' : `${n} entries`)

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

// A name that is not used yet. The icon follows the name and can be swapped.
function NewCategory({ category, choose }) {
  const [picked, pick] = useState(null)
  const [thinking, think] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => think(false), 450)
    return () => clearTimeout(timer)
  }, [])
  const icon = picked || category.icon
  return (
    <div className="new-category" aria-busy={thinking}>
      <div className="new-category-name">
        <span className={'tile big tint-' + category.tint + (thinking ? ' thinking' : ' pop')} key={thinking + icon}>
          <Icon name={thinking ? 'spark' : icon} size={33} weight={1.8} />
        </span>
        <span className="row-text">
          <strong>{category.name}</strong>
          <small role="status">
            <Icon name="spark" size={16} />
            {thinking ? 'Picking an icon' : picked ? 'New, with your icon' : 'New, icon picked for you'}
          </small>
        </span>
      </div>
      <div className="between">
        <span className="sub">Or use</span>
        {iconChoices(category.name, category.icon)
          .filter((name) => name !== icon)
          .slice(0, 5)
          .map((name) => (
            <IconButton
              className="swap"
              key={name}
              icon={name}
              label={'Use the ' + name + ' icon'}
              size={20}
              onClick={() => pick(name)}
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
  const { db } = useApp()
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
  const found = exact ? [{ ...exact, count: rankCategories(db).find((cat) => cat.id === exact.id).count }] : matchCategories(db, text)
  const fresh = newCategory(db, id, text)
  if (!found.length) return <NewCategory key={fresh.icon + fresh.id} category={fresh} choose={choose} />
  return (
    <>
      {found.map((cat) => (
        <Choice
          key={cat.id}
          cat={cat}
          text={`You already have this. ${entryCount(cat.count)}`}
          action="Use it"
          choose={choose}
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

  function accept(cat) {
    // Only the stored fields travel on. Counts are worked out when they are needed.
    choose(db.cats.find((item) => item.id === cat.id) || cat)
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
      accept(exactCategory(db, text) || matchCategories(db, text)[0] || newCategory(db, id, text))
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

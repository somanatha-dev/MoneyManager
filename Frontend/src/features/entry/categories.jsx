import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Empty, Segments } from '../../components/controls.jsx'
import { CategoryIcon } from '../../components/entries.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { levels, uid } from '../../domain/model.js'

export function CategoryForm({ item, select, parentPick }) {
  const { db, save, close, error } = useApp()
  const [name, setName] = useState(item?.name || '')
  const [level, setLevel] = useState(item?.level ?? 0)
  const [fixed, setFixed] = useState(item?.fixed || false)
  const [pinned, setPinned] = useState(item?.pinned || false)
  const [message, setMessage] = useState('')
  function submit(event) {
    event.preventDefault()
    const title = name.trim()
    if (
      !title ||
      db.cats.some((cat) => cat.id !== item?.id && cat.name.toLowerCase() === title.toLowerCase())
    ) {
      setMessage('Enter a unique category name, including archived categories.')
      return
    }
    const category = {
      id: item?.id || uid(),
      name: title,
      level,
      fixed,
      pinned,
      archived: item?.archived || false,
    }
    const cats = item
      ? db.cats.map((cat) => (cat.id === item.id ? category : cat))
      : [...db.cats, category]
    if (save({ ...db, cats }, 'Category saved.')) {
      select?.(category)
      close(parentPick ? 2 : 1)
    }
  }
  return (
    <form className="form" onSubmit={submit}>
      <Field label="Category name">
        <input
          data-focus=""
          value={name}
          maxLength={40}
          placeholder="e.g. Gym"
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <div className="priority-field">
        <h3>Suggested priority</h3>
        <Segments
          label="Suggested priority"
          values={levels}
          value={levels[level]}
          select={(name) => setLevel(levels.indexOf(name))}
        />
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} />
        Pin to quick entry
      </label>
      <label className="checkbox">
        <input type="checkbox" checked={fixed} onChange={(event) => setFixed(event.target.checked)} />
        Fixed bill by default
      </label>
      <FormError>{message || error}</FormError>
      <button className="btn primary" type="submit">
        Save category
      </button>
    </form>
  )
}

export function PickCategory({ select }) {
  const { db, open, close } = useApp()
  const [query, setQuery] = useState('')
  const results = db.cats.filter(
    (cat) => !cat.archived && cat.name.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <div className="form">
      <div className="search-field">
        <Icon name="search" />
        <input
          data-focus=""
          type="search"
          placeholder="Search categories"
          aria-label="Search categories"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {results.map((cat) => (
        <button
          type="button"
          className="choice"
          key={cat.id}
          onClick={() => {
            select(cat)
            close()
          }}
        >
          <CategoryIcon cat={cat.id} />
          <span>
            <strong>{cat.name}</strong>
            <small>{levels[cat.level]}</small>
          </span>
          <Icon name="right" />
        </button>
      ))}
      {!results.length && <Empty icon="search">No matching categories.</Empty>}
      <button
        type="button"
        className="btn primary"
        onClick={() => open('category', { select, parentPick: true })}
      >
        <Icon name="plus" />
        Create category
      </button>
    </div>
  )
}

export function Categories() {
  const { db, save, error, open } = useApp()
  function toggle(item, key) {
    const updated = { ...item, [key]: !item[key] }
    const message =
      key === 'archived'
        ? updated.archived
          ? 'Category archived.'
          : 'Category restored.'
        : updated.pinned
          ? 'Category pinned.'
          : 'Category unpinned.'
    save({ ...db, cats: db.cats.map((cat) => (cat.id === item.id ? updated : cat)) }, message)
  }
  return (
    <div className="form">
      <p>
        Category suggestions apply to new entries. Existing purchases keep their original priorities.
      </p>
      <div className="managed-categories">
        {db.cats.map((cat) => (
          <div className="managed-category" key={cat.id}>
            <button className="choice" type="button" onClick={() => open('category', { id: cat.id })}>
              <CategoryIcon cat={cat.id} />
              <span>
                <strong>{cat.name}</strong>
                <small>
                  {cat.archived ? 'Archived' : levels[cat.level] + (cat.pinned ? ' · Pinned' : '')}
                </small>
              </span>
              <Icon name="edit" size={16} />
            </button>
            <div className="category-actions">
              {!cat.archived && (
                <button type="button" className="text-button" onClick={() => toggle(cat, 'pinned')}>
                  {cat.pinned ? 'Unpin' : 'Pin'}
                </button>
              )}
              <button type="button" className="text-button" onClick={() => toggle(cat, 'archived')}>
                {cat.archived ? 'Restore' : 'Archive'}
              </button>
            </div>
          </div>
        ))}
      </div>
      <FormError>{error}</FormError>
      <button type="button" className="btn primary" onClick={() => open('category')}>
        <Icon name="plus" />
        New category
      </button>
    </div>
  )
}

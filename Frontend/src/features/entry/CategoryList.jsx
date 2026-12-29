import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton, Segments } from '../../components/controls.jsx'
import { CategoryTile } from '../../components/entries.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { entryCount } from '../../components/words.js'
import { categoryLook, guessIcon, iconChoices, newCategory, rankCategories } from '../../domain/categories.js'
import { addCategoryCommand, editCategoryCommand } from '../../domain/commands.js'
import { levels, uid } from '../../domain/model.js'

export function CategoryForm({ modal: { id } }) {
  const { db, save, close, error, assist } = useApp()
  const item = db.cats.find((cat) => cat.id === id)
  const [name, setName] = useState(item?.name || '')
  const [icon, setIcon] = useState(item ? categoryLook(item).icon : null)
  const [level, setLevel] = useState(item?.level ?? 1)
  const [fixed, setFixed] = useState(item?.fixed || false)
  const [message, setMessage] = useState('')
  const [freshId] = useState(uid)
  // What AI chose is only for the name it was asked about.
  const [byAI, setByAI] = useState({})
  const shown = (byAI.name === name.trim() && byAI.icon) || icon || guessIcon(name)

  function submit(event) {
    event.preventDefault()
    const title = name.trim()
    if (!title || db.cats.some((cat) => cat.id !== item?.id && cat.name.toLowerCase() === title.toLowerCase()))
      return setMessage('Use a name you don’t have yet, archived ones included.')
    const category = { ...(item || newCategory(db, freshId, title)), name: title, icon: shown, level, fixed }
    const cats = item ? db.cats.map((cat) => (cat.id === item.id ? category : cat)) : [...db.cats, category]
    const command = item
      ? editCategoryCommand(item.id, { name: title, icon: shown, level, fixed })
      : addCategoryCommand(category)
    if (save({ ...db, cats }, title + (item ? ' updated.' : ' added.'), command)) close()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Name">
        <input
          data-focus=""
          value={name}
          maxLength={40}
          placeholder="Gym, toys, books"
          onChange={(event) => {
            setName(event.target.value)
            setMessage('')
          }}
        />
      </Field>
      <div className="field" role="group" aria-label="Icon">
        <span className="field-name">Icon</span>
        <div className="chips">
          {iconChoices(name, shown, 7).map((choice) => (
            <IconButton
              className="filled"
              key={choice}
              icon={choice}
              label={'Use the ' + choice + ' icon'}
              aria-pressed={choice === shown}
              onClick={() => {
                setIcon(choice)
                setByAI({})
              }}
            />
          ))}
        </div>
        {assist.icon({
          ...{ name, shown, byItself: !icon },
          choose: (icon) => setByAI({ name: name.trim(), icon }),
        })}
      </div>
      <div className="field">
        <span className="field-name">Usually</span>
        <Segments
          label="How necessary it usually is"
          values={levels}
          value={levels[level]}
          select={(name) => setLevel(levels.indexOf(name))}
        />
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={fixed} onChange={(event) => setFixed(event.target.checked)} />
        Count it as a bill, not everyday spending
      </label>
      <FormError>{message || error}</FormError>
      <button className="btn primary large">Save</button>
    </form>
  )
}

export function Categories() {
  const { db, save, error, open } = useApp()
  const archived = db.cats.filter((cat) => cat.archived)
  const setArchived = (item, value) =>
    save(
      { ...db, cats: db.cats.map((cat) => (cat.id === item.id ? { ...cat, archived: value } : cat)) },
      `${item.name} ${value ? 'put away' : 'is back'}.`,
      editCategoryCommand(item.id, { archived: value })
    )
  return (
    <div className="form">
      <p>The ones you use most come first when you add money.</p>
      <div>
        {rankCategories(db).map((cat) => (
          <div className="row" key={cat.id}>
            <button type="button" className="row-main" onClick={() => open('category', { id: cat.id })}>
              <CategoryTile cat={cat} />
              <span className="row-text">
                <strong>{cat.name}</strong>
                <small>
                  {entryCount(cat.count)}, {levels[cat.level].toLowerCase()}
                </small>
              </span>
            </button>
            <button type="button" className="text-button" onClick={() => setArchived(cat, true)}>
              Archive
            </button>
          </div>
        ))}
      </div>
      {archived.length > 0 && (
        <div>
          <h3 className="heading small">Archived</h3>
          {archived.map((cat) => (
            <div className="row" key={cat.id}>
              <CategoryTile cat={cat} />
              <span className="row-text">
                <strong>{cat.name}</strong>
              </span>
              <button type="button" className="text-button" onClick={() => setArchived(cat, false)}>
                Restore
              </button>
            </div>
          ))}
        </div>
      )}
      <FormError>{error}</FormError>
      <button type="button" className="btn primary large" onClick={() => open('category')}>
        <Icon name="plus" />
        New category
      </button>
    </div>
  )
}

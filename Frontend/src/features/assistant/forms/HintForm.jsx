import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Field } from '../../../components/fields.jsx'
import { rememberCommand } from '../../../domain/commands.js'
import { uid } from '../../../domain/model.js'
import { words } from '../../../domain/suggest.js'
import { CategoryOptions } from '../EntryRows.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

/** Which category a description belongs to. It is only ever suggested, and saved entries stay as they are. */
export function HintForm({ proposal }) {
  const { db } = useApp()
  const form = useConfirm(proposal)
  const [text, setText] = useState(proposal.draft.words)
  const [cat, choose] = useState(proposal.draft.cat)
  function prepare() {
    const pattern = words(text)
    if (!pattern) throw Error('Enter a word from the description.')
    if (!cat) throw Error('Choose a category.')
    const name = db.cats.find(({ id }) => id === cat).name
    const body = { words: pattern, cat }
    return [body, `“${pattern}” will be suggested as ${name}.`, rememberCommand({ id: uid(), ...body })]
  }
  return (
    <div className="form ai-form">
      <Field label="When the description has" hint="Entries that are already saved do not change.">
        <input
          value={text}
          maxLength={60}
          onChange={(event) => {
            setText(event.target.value)
            form.warn('')
          }}
        />
      </Field>
      <Field label="Suggest this category">
        <select value={cat} onChange={(event) => choose(event.target.value)}>
          <option value="">Choose</option>
          <CategoryOptions chosen={cat} />
        </select>
      </Field>
      <Confirm form={form} save={prepare} label="Remember" />
    </div>
  )
}

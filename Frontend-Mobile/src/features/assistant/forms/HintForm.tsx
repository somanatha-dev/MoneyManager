import { useState } from 'react'
import { Field, Form, Input, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { rememberCommand } from '@/domain/commands.js'
import { uid } from '@/domain/model.js'
import { words } from '@/domain/suggest.js'
import { useApp } from '@/state/app'
import { useCategoryOptions } from '../EntryRows'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

/** Which category a description belongs to. It is only ever suggested, and saved entries stay as they are. */
export function HintForm({ proposal }: { proposal: ProposalOf<'hint'> }) {
  const { db } = useApp()
  const form = useConfirm(proposal)
  const categories = useCategoryOptions()
  const [text, setText] = useState(proposal.draft.words)
  const [cat, choose] = useState(proposal.draft.cat)
  return (
    <Sheet
      title="Remember this"
      footer={
        <Confirm
          form={form}
          label="Remember"
          save={() => {
            const pattern = words(text)
            if (!pattern) throw Error('Enter a word from the description.')
            if (!cat) throw Error('Choose a category.')
            const name = db.cats.find(({ id }) => id === cat)?.name
            const body = { words: pattern, cat }
            return [body, `“${pattern}” will be suggested as ${name}.`, rememberCommand({ id: uid(), ...body })]
          }}
        />
      }
    >
      <Form>
        <Field label="When the description has" hint="Entries that are already saved do not change.">
          <Input
            label="When the description has"
            maxLength={60}
            value={text}
            change={(value) => {
              setText(value)
              form.warn('')
            }}
          />
        </Field>
        <Field label="Suggest this category">
          <Select label="Suggest this category" value={cat} options={categories(cat)} change={choose} />
        </Field>
      </Form>
    </Sheet>
  )
}

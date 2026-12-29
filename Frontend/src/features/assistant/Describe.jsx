import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { isTooOften, readBills, readEntries, readSetup } from '../../domain/describe.js'
import { whyNot } from './words.js'

const kinds = {
  entries: {
    examples: ['₹850 groceries yesterday and ₹120 auto today', 'Received salary of ₹40,000', 'Paid Asha back ₹2,000'],
    hint: 'One or more things you paid or received. You can paste several lines.',
    none: 'Write what it was and how much, like “120 lunch today and 60 auto”.',
    read: (text, db, today) => ({ rows: readEntries(text, db, today) }),
  },
  bills: {
    examples: ['Wi-Fi ₹799 monthly on the 29th, electricity about ₹1,200 every two months, LPG every three months'],
    hint: 'Name each bill, its amount if you know it, and how often it comes.',
    none: 'Write a name and how often it comes, like “Rent 9,500 monthly on the 1st”.',
    read: (text, db, today) => ({ bills: readBills(text, db, today) }),
  },
  setup: {
    examples: ['I earn ₹40,000 on the 1st, pay ₹9,500 rent, spend about ₹12,000 a month and want to save ₹10,000'],
    hint: 'What you earn, your regular bills, and what you spend or want to save.',
    none: 'Write what you earn or spend in a month, like “I earn 40,000 and pay 9,500 rent”.',
    read: (text, db, today) => readSetup(text, today),
  },
}
const isEmpty = (draft) => draft.empty || (draft.rows || draft.bills)?.length === 0

// Reads a sentence on the device. If someone asks for it, AI reads it instead. Either way it is only a draft.
export function Describe({ kind }) {
  const { db, today, assist, open } = useApp()
  const { chats, cloud } = assist
  const { examples, hint, none, read } = kinds[kind]
  const [text, setText] = useState('')
  const [problem, warn] = useState('')
  const [reading, setReading] = useState(false)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const review = (draft) => assist.panel('proposal', { proposal: { kind, draft } })
  function edit(value) {
    request.current?.abort()
    setReading(false)
    setText(value)
    warn('')
  }
  function submit() {
    if (kind === 'bills' && isTooOften(text))
      return warn('Bills repeat by the month here. Choose a number of months, or add the payments one by one.')
    const draft = text.trim() ? read(text, db, today) : { empty: true }
    if (isEmpty(draft)) return warn(none)
    review(draft)
  }
  async function submitToAI() {
    const control = new AbortController()
    request.current = control
    setReading(true)
    warn('')
    const { items = [], problem: reason } = await chats.read(text.trim(), kind, control.signal)
    if (control.signal.aborted) return
    setReading(false)
    if (reason) return warn(reason === 'invalid' ? 'AI could not read this either. Try shorter words.' : whyNot(reason))
    if (!items.length) return warn(none)
    review(kind === 'bills' ? { bills: items } : { rows: items })
  }
  return (
    <form
      className="form ai-form"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Field label="Description" hint={hint}>
        <textarea data-focus="" rows={4} maxLength={1000} value={text} onChange={(event) => edit(event.target.value)} />
      </Field>
      <FormError>{problem}</FormError>
      <button className="btn primary">Review</button>
      {cloud && kind !== 'setup' && text.trim() && (
        <button type="button" className="btn" disabled={reading} onClick={submitToAI}>
          <Icon name="spark" size={18} />
          {reading ? 'Reading…' : 'Read it with AI'}
        </button>
      )}
      {!text && (
        <div className="ai-examples">
          {examples.map((example) => (
            <button type="button" key={example} onClick={() => edit(example)}>
              {example}
              <Icon name="arrow" />
            </button>
          ))}
        </div>
      )}
      <p className="sub">
        {cloud && kind !== 'setup'
          ? 'Your words are read on this device. “Read it with AI” sends them to Groq, without your name and account numbers.'
          : 'Your words are read on this device. Nothing is saved until you have checked it.'}
      </p>
      {kind === 'setup' && (
        <button type="button" className="text-button" onClick={() => open('setup')}>
          Fill it in myself
        </button>
      )}
    </form>
  )
}

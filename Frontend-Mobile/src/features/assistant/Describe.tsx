import { useEffect, useRef, useState } from 'react'
import { Button, TextButton } from '@/components/buttons'
import { Field, Form, Input, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { isTooOften, readBills, readEntries, readSetup, type BillDraft, type EntryDraft } from '@/domain/describe.js'
import { useApp } from '@/state/app'
import type { LedgerData } from '@/types'
import { useConnected } from './connected'
import { Examples } from './parts'
import type { Proposal } from './types'
import { whyNot } from './words.js'

export type DescribeKind = 'entries' | 'bills' | 'setup'
type Reader = {
  title: string
  examples: string[]
  hint: string
  /** What to say when nothing could be read. */
  none: string
  read: (text: string, db: LedgerData, today: string) => Proposal | null
}
const asEntries = (rows: EntryDraft[]): Proposal | null => (rows.length ? { kind: 'entries', draft: { rows } } : null)
const asBills = (bills: BillDraft[]): Proposal | null => (bills.length ? { kind: 'bills', draft: { bills } } : null)

const kinds: Record<DescribeKind, Reader> = {
  entries: {
    title: 'Describe entries',
    examples: ['₹850 groceries yesterday and ₹120 auto today', 'Received salary of ₹40,000', 'Paid Asha back ₹2,000'],
    hint: 'One or more things you paid or received. You can paste several lines.',
    none: 'Write what it was and how much, like “120 lunch today and 60 auto”.',
    read: (text, db, today) => asEntries(readEntries(text, db, today)),
  },
  bills: {
    title: 'Describe bills',
    examples: ['Wi-Fi ₹799 monthly on the 29th, electricity about ₹1,200 every two months, LPG every three months'],
    hint: 'Name each bill, its amount if you know it, and how often it comes.',
    none: 'Write a name and how often it comes, like “Rent 9,500 monthly on the 1st”.',
    read: (text, db, today) => asBills(readBills(text, db, today)),
  },
  setup: {
    title: 'Start with a sentence',
    examples: ['I earn ₹40,000 on the 1st, pay ₹9,500 rent, spend about ₹12,000 a month and want to save ₹10,000'],
    hint: 'What you earn, your regular bills, and what you spend or want to save.',
    none: 'Write what you earn or spend in a month, like “I earn 40,000 and pay 9,500 rent”.',
    read(text, db, today) {
      const draft = readSetup(text, today)
      return draft.empty ? null : { kind: 'setup', draft }
    },
  },
}

/** Reads a sentence on the phone. If someone asks for it, AI reads it instead. Either way it is only a draft. */
export function Describe({ kind }: { kind: DescribeKind }) {
  const { db, today, open } = useApp()
  const { chats, cloud, panel } = useConnected()
  const { title, examples, hint, none, read } = kinds[kind]
  const [text, setText] = useState('')
  const [problem, warn] = useState('')
  const [reading, setReading] = useState(false)
  const request = useRef<AbortController>(undefined)
  useEffect(() => () => request.current?.abort(), [])

  function edit(value: string) {
    request.current?.abort()
    setReading(false)
    setText(value)
    warn('')
  }
  function review(proposal: Proposal | null) {
    if (proposal) panel({ view: 'proposal', proposal })
    else warn(none)
  }
  function submit() {
    if (kind === 'bills' && isTooOften(text))
      return warn('Bills repeat by the month here. Choose a number of months, or add the payments one by one.')
    review(text.trim() ? read(text, db, today) : null)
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
    review(kind === 'bills' ? asBills(items as BillDraft[]) : asEntries(items as EntryDraft[]))
  }
  return (
    <Sheet
      title={title}
      footer={
        <>
          <Message>{problem}</Message>
          <Button tone="primary" size="large" onPress={submit}>
            Review
          </Button>
          {cloud && kind !== 'setup' && !!text.trim() && (
            <Button icon="spark" disabled={reading} onPress={submitToAI}>
              {reading ? 'Reading…' : 'Read it with AI'}
            </Button>
          )}
        </>
      }
    >
      <Form>
        <Field label="Description" hint={hint}>
          <Input
            label="Description"
            multiline
            autoFocus
            autoCapitalize="sentences"
            maxLength={1000}
            value={text}
            change={edit}
            box={{ minHeight: 120, alignItems: 'flex-start' }}
            style={{ minHeight: 112, paddingVertical: 12, lineHeight: 22, textAlignVertical: 'top' }}
          />
        </Field>
        {!text && <Examples list={examples.map((example) => ({ title: example, onPress: () => edit(example) }))} />}
        <Text kind="sub">
          {cloud && kind !== 'setup'
            ? 'Your words are read on this phone. “Read it with AI” sends them to Groq, without your name and account numbers.'
            : 'Your words are read on this phone. Nothing is saved until you have checked it.'}
        </Text>
        {kind === 'setup' && <TextButton onPress={() => open('setup')}>Fill it in myself</TextButton>}
      </Form>
    </Sheet>
  )
}

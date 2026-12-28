import { useState } from 'react'
import { Button, TextButton } from '@/components/buttons'
import { Field, Form, Input, Message } from '@/components/fields'
import { Fold } from '@/components/Fold'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { uid } from '@/domain/model.js'
import { examples } from './answers.js'
import { Examples } from './parts'
import { billDrafts } from './sample.js'
import type { Proposal } from './types'
import { usePreview } from './usePreview'

type Kind = 'entries' | 'bills' | 'setup'
const titles: Record<Kind, string> = {
  setup: 'Start with a sentence',
  bills: 'Describe bills',
  entries: 'Describe entries',
}
const sentences: Record<Kind, string[]> = {
  entries: [examples[11], 'Received salary of ₹40,000', 'Paid ₹9,500 rent and ₹799 for Wi-Fi'],
  bills: [examples[9]],
  setup: [examples[10]],
}

function problemWith(kind: Kind, text: string) {
  if (kind === 'bills' && /\b(weekly|daily|fortnightly|weeks?|days?)\b/i.test(text))
    return 'This preview supports calendar months, one-time bills and refills. Choose a different interval.'
  const unread =
    !text.trim() || (kind === 'bills' && !billDrafts(text).length) || (kind === 'setup' && !/earn|salary/i.test(text))
  return unread ? 'Try one of the examples below or edit your sentence.' : ''
}

/** Turns a sentence into entries, bills or a plan to check. */
export function Describe({ kind }: { kind: Kind }) {
  const { panel, close, open } = usePreview()
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const write = (value: string) => {
    setText(value)
    setMessage('')
  }
  const suggest = (proposal: Omit<Proposal, 'kind'>) =>
    panel({ view: 'proposal', id: uid(), proposal: { kind, ...proposal } })
  function review() {
    const problem = problemWith(kind, text)
    setMessage(problem)
    if (!problem) suggest({ input: text })
  }
  return (
    <Sheet
      title={titles[kind]}
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" onPress={review}>
            Review
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">Sample only, in English. Today is 27 Dec 2026. Use made-up details.</Text>
        <Field label="Description">
          <Input
            label="Description"
            multiline
            autoCapitalize="sentences"
            value={text}
            change={write}
            box={{ minHeight: 120, alignItems: 'flex-start' }}
            style={{ minHeight: 112, paddingVertical: 12, lineHeight: 22, textAlignVertical: 'top' }}
          />
        </Field>
        <Examples list={sentences[kind].map((title) => ({ title, onPress: () => write(title) }))} />
        {kind === 'entries' && (
          <Fold title="Try a transcript, receipt or statement">
            <Examples
              icon="right"
              list={[
                { title: 'Voice transcript', onPress: () => write('Paid ₹65 for breakfast today') },
                {
                  title: 'Market receipt',
                  onPress: () => suggest({ sample: 'receipt', input: '₹350 groceries yesterday' }),
                },
                {
                  title: 'Statement',
                  onPress: () =>
                    suggest({
                      sample: 'statement',
                      input: '₹120 lunch today\n₹220 auto yesterday\nReceived ₹900 other income',
                    }),
                },
              ]}
            />
          </Fold>
        )}
        <TextButton onPress={() => (kind === 'setup' ? open('setup') : close())}>Fill it in myself</TextButton>
      </Form>
    </Sheet>
  )
}

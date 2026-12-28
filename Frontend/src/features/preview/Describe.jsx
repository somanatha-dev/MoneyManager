import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { uid } from '../../domain/model.js'
import { examples } from './answers.js'
import { billDrafts } from './sample.js'

const defaults = { entries: 11, bills: 9, setup: 10 }
export function Describe({ kind }) {
  const {
    assist: { panel },
    close,
    open,
  } = useApp()
  const [text, edit] = useState('')
  const [error, warn] = useState('')
  const options =
    kind === 'entries'
      ? [examples[11], 'Received salary of ₹40,000', 'Paid ₹9,500 rent and ₹799 for Wi-Fi']
      : [examples[defaults[kind]]]
  function review() {
    if (kind === 'bills' && /\b(weekly|daily|fortnightly|weeks?|days?)\b/i.test(text))
      return warn(
        'This preview supports calendar months, one-time bills and refills. Choose a different interval.'
      )
    if (
      !text.trim() ||
      (kind === 'bills' && !billDrafts(text).length) ||
      (kind === 'setup' && !/earn|salary/i.test(text))
    )
      return warn('Try one of the examples below or edit your sentence.')
    panel('proposal', { proposal: { kind, input: text }, id: uid(), nested: true })
  }
  return (
    <div className="form ai-form">
      <p>Sample only, in English. Today is 27 Dec 2026. Use made-up details.</p>
      <Field label="Description">
        <textarea
          data-focus=""
          rows={4}
          value={text}
          onChange={(e) => {
            edit(e.target.value)
            warn('')
          }}
        />
      </Field>
      <FormError>{error}</FormError>
      <button type="button" className="btn primary" onClick={review}>
        {error ? 'Retry' : 'Review'}
      </button>
      <div className="ai-examples">
        {options.map((q) => (
          <button key={q} onClick={() => edit(q)}>
            {q}
            <Icon name="arrow" />
          </button>
        ))}
      </div>
      {kind === 'entries' && (
        <details className="options">
          <summary>
            Try a transcript, receipt or statement
            <Icon name="plus" size={18} />
          </summary>
          <div className="ai-examples">
            {[
              ['Voice transcript', 'Paid ₹65 for breakfast today', 'voice'],
              ['Market receipt', '₹350 groceries yesterday', 'receipt'],
              [
                'Statement',
                '₹120 lunch today\n₹220 auto yesterday\nReceived ₹900 other income',
                'statement',
              ],
            ].map(([title, input, sample]) => (
              <button
                key={sample}
                onClick={() =>
                  sample === 'voice'
                    ? edit(input)
                    : panel('proposal', { id: uid(), nested: true, proposal: { kind, input, sample } })
                }
              >
                {title}
                <Icon name="right" />
              </button>
            ))}
          </div>
        </details>
      )}
      <button type="button" className="text-button" onClick={() => (kind === 'setup' ? open('setup') : close())}>
        Fill it in myself
      </button>
    </div>
  )
}

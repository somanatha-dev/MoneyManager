import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { IconButton } from '../../components/controls.jsx'

const questions = [
  'Why did I spend more this month?',
  'Which bills are due next week?',
  'Can I buy a ₹5,000 smartwatch before payday?',
]

// The preview answers these from sample data. Nothing is sent anywhere.
export function AskCard() {
  const { ask } = useApp()
  const [text, setText] = useState('')
  if (!ask) return null
  return (
    <section className="card home-ask">
      <CardHead title="Ask about your money">
        <span className="tag">Sample answers</span>
      </CardHead>
      <div className="chips">
        {questions.map((question) => (
          <button type="button" className="chip" key={question} onClick={() => ask(question)}>
            {question}
          </button>
        ))}
      </div>
      <form
        className="ask-line"
        onSubmit={(event) => {
          event.preventDefault()
          ask(text)
        }}
      >
        <input
          aria-label="Your question"
          placeholder="Type a question"
          value={text}
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
        />
        <IconButton icon="up" label="Ask" type="submit" />
      </form>
    </section>
  )
}

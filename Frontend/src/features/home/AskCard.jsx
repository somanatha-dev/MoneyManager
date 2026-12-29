import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { IconButton } from '../../components/controls.jsx'
import { questionsFor } from '../assistant/words.js'

// The chat answers from the entries of this account.
export function AskCard() {
  const { ask, assist, db, today } = useApp()
  const [text, setText] = useState('')
  if (!ask) return null
  const ai = assist.state === 'on'
  const questions = questionsFor(db, today, ai).first
  return (
    <section className="card home-ask">
      <CardHead title={ai ? 'Ask AI about your money' : 'Ask about your money'}>
        <button type="button" className="text-button" onClick={() => ask()}>
          Open chat
        </button>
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
          placeholder={ai ? 'Ask anything, in your own words' : 'Type a question'}
          value={text}
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
        />
        <IconButton icon="up" label="Ask" type="submit" />
      </form>
    </section>
  )
}

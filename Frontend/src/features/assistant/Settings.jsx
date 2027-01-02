import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Switch } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { forgetCommand, rememberCommand } from '../../domain/commands.js'
import { AIOffer } from './ai.jsx'
import { CategoryOptions } from './EntryRows.jsx'
import { aiLeft, switchedOff, whyNot } from './words.js'

function Choice({ name, title, text }) {
  const { settings, chats } = useApp().assist
  return (
    <div className="choice">
      <span className="row-text">
        {title}
        {text && <small>{text}</small>}
      </span>
      <Switch on={settings[name]} label={title} change={() => chats.set({ [name]: !settings[name] })} />
    </div>
  )
}

// Asked once before anything may leave the server, and again after it was switched off.
function Consent({ done }) {
  const { chats } = useApp().assist
  return (
    <div className="ai-box">
      <h3 className="heading small">Before you switch this on</h3>
      <p>
        For open questions and insights, the server sends your question and a summary to Groq, a company that runs AI
        models. The summary has totals: what you earned, spent, kept and owe, your cash and limit, and your categories
        and savings goals with their names. So that AI knows what you talked about, your last five questions of today go
        along with their answers. When AI reads a sentence, or suggests a category or an icon, it gets those words and
        the names of your categories. Your list of entries is never sent.
      </p>
      <p>
        Your own name, the names of people you borrowed from, and account and phone numbers are taken out first. Any
        other name that you type is sent with your words, so leave it out if it is private.
      </p>
      <p>
        AI also looks for insights, categories and icons by itself while you use the app. You can switch that off
        separately. Every amount is still worked out here. Groq says that it does not keep requests, except for up to 30
        days when it looks into misuse. The app only uses its free plan.
      </p>
      <div className="buttons">
        <button type="button" className="btn" onClick={done}>
          Not now
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={async () => (await chats.set({ cloud: true })) && done()}
        >
          Switch on
        </button>
      </div>
    </div>
  )
}

function CloudChoice() {
  const { settings, chats, info, state } = useApp().assist
  const [asking, ask] = useState(false)
  const left = aiLeft(info)
  return (
    <>
      <div className="choice">
        <span className="row-text">
          Use AI
          <small>
            {settings.cloud && !info.cloud.ready
              ? switchedOff(info) || whyNot(info.cloud.reason)
              : 'Answers open questions, explains changes, finds insights, and picks categories and icons.'}
          </small>
          {left && <small role="status">{left}</small>}
        </span>
        <Switch
          on={settings.cloud}
          label="Use AI"
          change={() => (settings.cloud ? chats.set({ cloud: false }) : ask(!asking))}
        />
      </div>
      {!settings.cloud && !asking && ['missing', 'switched'].includes(state) && <AIOffer />}
      {asking && !settings.cloud && <Consent done={() => ask(false)} />}
      {settings.cloud && (
        <Choice
          name="automatic"
          title="Suggest by itself"
          text="Finds insights when you open Home or Reports, and picks a category or an icon when you type a new name. Without this, AI only works when you tap."
        />
      )}
    </>
  )
}

function Remembered() {
  const { db, save } = useApp()
  const { hints = [] } = db
  const change = (hint, cat) =>
    save(null, `“${hint.words}” changed.`, rememberCommand({ id: hint.id, words: hint.words, cat }))
  return (
    <section>
      <h3 className="heading small">Remembered categories</h3>
      {!hints.length && <p className="sub">Choose a category for an entry, then tap “Remember” to see it here.</p>}
      {hints.map((hint) => {
        const archived = db.cats.find(({ id }) => id === hint.cat)?.archived
        return (
          <div className="ai-clearable" key={hint.id}>
            <Field
              label={hint.words}
              hint={archived ? 'This category is archived, so it is not suggested.' : undefined}
            >
              <select value={hint.cat} onChange={(event) => change(hint, event.target.value)}>
                <CategoryOptions chosen={hint.cat} />
              </select>
            </Field>
            <button
              type="button"
              className="text-button"
              aria-label={'Forget ' + hint.words}
              onClick={() => save(null, `“${hint.words}” is forgotten.`, forgetCommand(hint.id))}
            >
              Forget
            </button>
          </div>
        )
      })}
    </section>
  )
}

export function Settings() {
  const { assist, error } = useApp()
  const { info, settings, chats, panel } = assist
  if (!info)
    return (
      <div className="form">
        <FormError>{error}</FormError>
        <p>The assistant’s settings could not be loaded.</p>
        <button type="button" className="btn primary" onClick={() => chats.load()}>
          Try again
        </button>
      </div>
    )
  return (
    <div className="form ai-form">
      <p>
        Answers are worked out from your own entries on this app’s server. Nothing is ever changed without your
        confirmation.
      </p>
      <FormError>{error}</FormError>
      <div>
        <Choice
          name="on"
          title="Assistant"
          text={settings.on ? '' : 'The chat and all suggestions are switched off.'}
        />
        {settings.on && (
          <>
            <CloudChoice />
            <Choice
              name="history"
              title="Save my chats"
              text="Off means that new chats are not saved. Chats you already have stay until you delete them."
            />
            <Choice name="suggest" title="Category suggestions" />
            <Choice name="observe" title="Observations on Home" />
            <Choice name="repeats" title="Point out payments that repeat" />
          </>
        )}
        <button type="button" className="choice" onClick={() => panel('history')}>
          Your chats
          <Icon name="right" size={18} />
        </button>
      </div>
      <Remembered />
    </div>
  )
}

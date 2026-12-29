import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { Chat } from './Chat.jsx'

/** Stands in for the chat while it cannot be used. A chat repeats amounts, so it is covered with them. */
function Covered() {
  const { prefs, changePrefs, assist, navigate } = useApp()
  const { info, chats } = assist
  const [icon, title, text, action, act] = prefs.hidden
    ? [
        'lock',
        'Your chat is covered',
        'It repeats amounts, and those are hidden.',
        'Show amounts',
        () => changePrefs({ hidden: false }),
      ]
    : info
      ? [
          'spark',
          'The assistant is switched off',
          'You can switch it on again whenever you like.',
          'Switch on',
          () => chats.set({ on: true }),
        ]
      : [
          'spark',
          'The assistant is not here yet',
          'Check your connection. Everything else works without it.',
          'Try again',
          () => chats.load(),
        ]
  return (
    <section className="ai-mask">
      <span className="tile round">
        <Icon name={icon} size={24} />
      </span>
      <h1 className="headline">{title}</h1>
      <p className="lede">{text}</p>
      <button type="button" className="btn primary large" onClick={act}>
        {action}
      </button>
      <button type="button" className="text-button" onClick={() => navigate('Home')}>
        Back to Home
      </button>
    </section>
  )
}

export default function ChatPage() {
  return useApp().assist.active ? <Chat /> : <Covered />
}

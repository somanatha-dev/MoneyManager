import { Redirect } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Text } from '@/components/Text'
import { goBack, goTo } from '@/lib/navigate'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { AIOffer, AIStatus } from './ai'
import { Answer } from './Answer'
import { Chat } from './Chat'
import { useConnected } from './connected'
import { Cover } from './parts'
import type { ChatView } from './types'
import { chipsOf, copyOf, ledes, questionsFor, without } from './words.js'

const aboutSelection = ['Explain this selection', 'Where did most of it go?', 'Compare this with the time before']

/** Above the questions of a saved chat: whether it is still opening, and a way to earlier ones. */
function Above() {
  const { chats } = useConnected()
  const { muted } = useColors()
  const { loading, problem, more } = chats.thread
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingTop: 18 }}>
      {loading && <ActivityIndicator color={muted} accessibilityLabel="Opening the chat" />}
      {!!problem && <Text accessibilityRole="alert">{problem}</Text>}
      {more && !loading && <TextButton onPress={() => void chats.earlier()}>Earlier questions</TextButton>}
    </View>
  )
}

function useChatView(): ChatView {
  const { db, today } = useApp()
  const { chats, cloud, isOld } = useConnected()
  const { thread } = chats
  return {
    Answer,
    placeholder: cloud ? 'Ask anything about your money' : 'Ask about your money',
    status: <AIStatus />,
    longest: 600,
    noted: 'Noted. Thank you.',
    intro:
      thread.scope.label || thread.scope.ids
        ? {
            title: 'What would you like to understand?',
            lede: 'About what you had on the screen.',
            first: aboutSelection,
          }
        : {
            title: 'What would you like to know?',
            lede: cloud
              ? ledes.on
              : 'Answers come from your own entries. You can also describe an expense or a bill here.',
            ...questionsFor(db, today, cloud),
            foot: <AIOffer />,
          },
    chips: chipsOf(thread.scope, db, today).map(({ label, drop }) => ({
      label,
      remove: () => chats.patch({ scope: without(thread.scope, drop) }),
    })),
    above: (thread.loading || thread.problem || thread.more) && <Above />,
    /** A question that got no answer is asked again in its place. An answered one is asked again below. */
    send: (text, message) =>
      void (message?.status === 'done' ? chats.send(text, null, message.before) : chats.send(text, message)),
    /** Whether AI could give another answer than the one the app worked out. */
    deeper: ({ answer }) => cloud && !!answer && !answer.by && !answer.proposal && !answer.refused && !answer.options,
    askAI: (message) => void chats.send(message.input, null, message.before, true),
    again: (message) => (message.status === 'done' ? isOld(message) && 'Refresh' : 'Retry'),
    waiting: ({ status, problem, ai }) =>
      status === 'checking'
        ? ai || cloud
          ? 'Working on your answer…'
          : 'Checking your entries…'
        : status === 'stopped'
          ? 'Reply stopped.'
          : problem || '',
    copy: ({ answer }) => copyOf(answer!),
    rate: chats.rate,
  }
}

function Connected() {
  const { chats, panel } = useConnected()
  return (
    <Chat
      view={useChatView()}
      chats={chats}
      back={() => goBack('Ask', 'Home')}
      history={() => panel({ view: 'history' })}
    />
  )
}

/** The chat of whoever is signed in. It repeats amounts, so it is covered with them. */
export function AskPage() {
  const { prefs, changePrefs, assist } = useApp()
  const { active, info, chats } = useConnected()
  // Without an account there is nobody to work out answers.
  if (!assist) return <Redirect href="/" />
  if (active) return <Connected />
  const home = { leave: 'Back to Home', onLeave: () => goTo('Home') }
  if (prefs.hidden)
    return (
      <Cover
        icon="lock"
        title="Your chat is covered"
        text="It repeats amounts, and those are hidden."
        action="Show amounts"
        onPress={() => changePrefs({ hidden: false })}
        {...home}
      />
    )
  if (info)
    return (
      <Cover
        icon="spark"
        title="The assistant is switched off"
        text="You can switch it on again whenever you like."
        action="Switch on"
        onPress={() => void chats.set({ on: true })}
        {...home}
      />
    )
  return (
    <Cover
      icon="spark"
      title="The assistant is not here yet"
      text="Check your connection. Everything else works without it."
      action="Try again"
      onPress={() => void chats.load()}
      {...home}
    />
  )
}

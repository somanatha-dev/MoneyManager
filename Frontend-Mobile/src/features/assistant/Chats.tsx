import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { goAsk } from '@/lib/navigate'
import { useApp } from '@/state/app'
import { useConnected } from './connected'
import { History } from './History'
import type { ChatSummary } from './types'

function ClearAll({ count }: { count: number }) {
  const { chats } = useConnected()
  const [asked, ask] = useState(false)
  if (!asked) return <TextButton onPress={() => ask(true)}>Clear history</TextButton>
  return (
    <>
      <Text>Delete all {count} chats for good? Your entries stay as they are.</Text>
      <Buttons>
        <Button grow onPress={() => ask(false)}>
          Cancel
        </Button>
        <Button grow tone="danger" onPress={async () => (await chats.clear()) && ask(false)}>
          Delete all
        </Button>
      </Buttons>
    </>
  )
}

/** The saved chats of this account. Words are looked for in names here, and in questions on the server. */
export function Chats() {
  const { close, error } = useApp()
  const { chats, settings } = useConnected()
  const { thread } = chats
  const [found, setFound] = useState<ChatSummary[] | null>(null)
  const [query, setQuery] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const load = useEffectEvent(() => void chats.list())
  useEffect(() => {
    load()
    return () => clearTimeout(timer.current)
  }, [])

  function search(text: string) {
    setQuery(text)
    setFound(null)
    clearTimeout(timer.current)
    if (text.trim().length > 1) timer.current = setTimeout(async () => setFound(await chats.find(text.trim())), 350)
  }
  const words = query.trim().toLowerCase()
  const all = chats.chats || []
  const threads = all
    .filter(({ id, title }) => title.toLowerCase().includes(words) || found?.some((chat) => chat.id === id))
    .map(({ id, title, turns }) => {
      const current = id === thread.conversation
      return { id, title, count: turns, current, draft: current && !!thread.draft }
    })
  return (
    <Sheet title="Your chats">
      <Form>
        <Message>{error}</Message>
        {!settings.history && (
          <Text color="muted">New chats are not saved. You can change that in the assistant’s settings.</Text>
        )}
        {chats.chats ? (
          <History
            {...{ threads, search }}
            rename={chats.rename}
            remove={chats.remove}
            warning="for good"
            empty="Your chats will be listed here."
            select={(id) => {
              void chats.select(id)
              close(99)
              goAsk()
            }}
          />
        ) : (
          !error && <ActivityIndicator accessibilityLabel="Loading your chats" />
        )}
        {all.length > 0 && <ClearAll count={all.length} />}
      </Form>
    </Sheet>
  )
}

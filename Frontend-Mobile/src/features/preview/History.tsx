import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, IconButton } from '@/components/buttons'
import { Empty, RowItem } from '@/components/cards'
import { FindField, Form, Input } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import type { Thread } from './useChats'
import { usePreview } from './usePreview'

const contents = (thread: Thread) =>
  [thread.title, ...thread.messages.flatMap((message) => [message.input, message.answer?.text])].join(' ').toLowerCase()

/** Renames or deletes one conversation. */
function EditThread({ thread, remove, done }: { thread: Thread; remove: boolean; done: () => void }) {
  const { chats } = usePreview()
  const [title, setTitle] = useState(thread.title)
  function submit() {
    if (remove) chats.remove(thread.id)
    else if (title.trim()) chats.rename(thread.id, title.trim())
    else return
    done()
  }
  return (
    <Form gap={12} style={styles.edit}>
      {remove ? (
        <Text>Delete “{thread.title}” and its draft?</Text>
      ) : (
        <Input
          label="Conversation name"
          autoFocus
          maxLength={80}
          value={title}
          change={setTitle}
          returnKeyType="done"
          onSubmitEditing={submit}
        />
      )}
      <Buttons>
        <Button grow onPress={done}>
          Cancel
        </Button>
        <Button grow tone={remove ? 'danger' : 'primary'} onPress={submit}>
          {remove ? 'Delete' : 'Save name'}
        </Button>
      </Buttons>
    </Form>
  )
}

export function History() {
  const { chats, close } = usePreview()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<{ id: string; remove: boolean } | null>(null)
  const shown = chats.history.filter((thread) => contents(thread).includes(query.toLowerCase()))
  return (
    <Sheet title="Chat history">
      <FindField label="Search conversations" value={query} change={setQuery} />
      {!shown.length && <Empty icon="spark">No conversations found.</Empty>}
      {shown.map((thread, i) => {
        const current = thread.id === chats.thread.id
        const count = thread.messages.length
        if (editing?.id === thread.id)
          return <EditThread key={thread.id} thread={thread} remove={editing.remove} done={() => setEditing(null)} />
        return (
          <RowItem
            key={thread.id}
            first={!i}
            title={thread.title}
            text={[current && 'Open now', `${count} ${count === 1 ? 'question' : 'questions'}`, thread.draft && 'draft']
              .filter(Boolean)
              .join(', ')}
            onPress={() => {
              chats.select(thread.id)
              close()
            }}
            end={
              <View style={styles.tools}>
                <IconButton
                  icon="edit"
                  label={'Rename ' + thread.title}
                  onPress={() => setEditing({ id: thread.id, remove: false })}
                />
                <IconButton
                  icon="trash"
                  label={'Delete ' + thread.title}
                  onPress={() => setEditing({ id: thread.id, remove: true })}
                />
              </View>
            }
          />
        )
      })}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  edit: { paddingVertical: 14 },
  tools: { flexDirection: 'row', marginRight: -10 },
})

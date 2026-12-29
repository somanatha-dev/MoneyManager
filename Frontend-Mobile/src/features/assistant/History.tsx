import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, IconButton } from '@/components/buttons'
import { Empty, RowItem } from '@/components/cards'
import { FindField, Form, Input } from '@/components/fields'
import { Text } from '@/components/Text'

type Item = { id: string; title: string; count: number; current: boolean; draft: boolean }
type Actions = {
  rename: (id: string, title: string) => unknown
  remove: (id: string) => unknown
  /** What is lost when one is deleted. */
  warning: string
}
type HistoryProps = Actions & {
  threads: Item[]
  /** Called with every change of the words. */
  search: (text: string) => void
  select: (id: string) => void
  empty?: string
}
type EditProps = Actions & { thread: Item; removing: boolean; done: () => void }

/** Renames or deletes one conversation. */
function EditThread({ thread, removing, warning, rename, remove, done }: EditProps) {
  const [title, setTitle] = useState(thread.title)
  function submit() {
    if (removing) remove(thread.id)
    else if (title.trim()) rename(thread.id, title.trim())
    else return
    done()
  }
  return (
    <Form gap={12} style={styles.edit}>
      {removing ? (
        <Text>
          Delete “{thread.title}” {warning}?
        </Text>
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
        <Button grow tone={removing ? 'danger' : 'primary'} onPress={submit}>
          {removing ? 'Delete' : 'Save name'}
        </Button>
      </Buttons>
    </Form>
  )
}

/** A list of chats, with a search and ways to rename or delete each. */
export function History({ threads, search, select, empty, ...actions }: HistoryProps) {
  const [query, setQuery] = useState('')
  const [editing, edit] = useState<{ id: string; removing: boolean } | null>(null)
  return (
    <>
      <FindField
        label="Search conversations"
        value={query}
        maxLength={100}
        change={(text) => {
          setQuery(text)
          search(text)
        }}
      />
      {!threads.length && <Empty icon="spark">{(!query && empty) || 'No conversations found.'}</Empty>}
      <View>
        {threads.map((thread, i) => {
          const { id, title, count, current, draft } = thread
          if (editing?.id === id)
            return (
              <EditThread key={id} {...actions} thread={thread} removing={editing.removing} done={() => edit(null)} />
            )
          return (
            <RowItem
              key={id}
              first={!i}
              title={title}
              text={[current && 'Open now', `${count} ${count === 1 ? 'question' : 'questions'}`, draft && 'draft']
                .filter(Boolean)
                .join(', ')}
              onPress={() => select(id)}
              end={
                <View style={styles.tools}>
                  <IconButton icon="edit" label={'Rename ' + title} onPress={() => edit({ id, removing: false })} />
                  <IconButton icon="trash" label={'Delete ' + title} onPress={() => edit({ id, removing: true })} />
                </View>
              }
            />
          )
        })}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  edit: { paddingVertical: 14 },
  tools: { flexDirection: 'row', marginRight: -10 },
})

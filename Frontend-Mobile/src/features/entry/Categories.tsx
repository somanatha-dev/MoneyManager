import { useState } from 'react'
import { View } from 'react-native'
import { Button, Chips, IconButton, TextButton } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Checkbox, Segments } from '@/components/controls'
import { CategoryTile } from '@/components/entries'
import { Field, Form, Input, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import { categoryLook, guessIcon, iconChoices, newCategory, rankCategories } from '@/domain/categories.js'
import { addCategoryCommand, editCategoryCommand } from '@/domain/commands.js'
import { levels, uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import type { Category } from '@/types'

export function CategoryForm({ id }: SheetOptions['category']) {
  const { db, save, close, error, assist } = useApp()
  const c = useColors()
  const item = db.cats.find((cat) => cat.id === id)
  const [name, setName] = useState(item?.name || '')
  const [icon, setIcon] = useState(item ? categoryLook(item).icon : null)
  const [level, setLevel] = useState(item?.level ?? 1)
  const [fixed, setFixed] = useState(item?.fixed || false)
  const [message, setMessage] = useState('')
  const [freshId] = useState(uid)
  // What AI chose is only for the name it was asked about.
  const [byAI, setByAI] = useState<{ name?: string; icon?: string }>({})
  const shown = (byAI.name === name.trim() && byAI.icon) || icon || guessIcon(name)

  function submit() {
    const title = name.trim()
    if (!title || db.cats.some((cat) => cat.id !== item?.id && cat.name.toLowerCase() === title.toLowerCase()))
      return setMessage('Use a name you don’t have yet, archived ones included.')
    const category = { ...(item || newCategory(db, freshId, title)), name: title, icon: shown, level, fixed }
    const cats = item ? db.cats.map((cat) => (cat.id === item.id ? category : cat)) : [...db.cats, category]
    const command = item
      ? editCategoryCommand(item.id, { name: title, icon: shown, level, fixed })
      : addCategoryCommand(category)
    if (save({ ...db, cats }, title + (item ? ' updated.' : ' added.'), command)) close()
  }

  return (
    <Sheet
      title={item ? 'Edit category' : 'New category'}
      footer={
        <Button tone="primary" size="large" onPress={submit}>
          Save
        </Button>
      }
    >
      <Form>
        <Field label="Name">
          <Input
            label="Name"
            autoFocus={!item}
            value={name}
            maxLength={40}
            placeholder="Gym, toys, books"
            returnKeyType="done"
            change={(text) => {
              setName(text)
              setMessage('')
            }}
          />
        </Field>
        <Field label="Icon">
          <Chips>
            {iconChoices(name, shown, 7).map((choice) => {
              const on = choice === shown
              return (
                <IconButton
                  key={choice}
                  icon={choice}
                  label={'Use the ' + choice + ' icon'}
                  selected={on}
                  haptic="select"
                  color={on ? c.onSelect : c.ink}
                  background={on ? c.select : c.raised}
                  onPress={() => {
                    setIcon(choice)
                    setByAI({})
                  }}
                />
              )
            })}
          </Chips>
          {assist?.icon?.({
            ...{ name, shown, byItself: !icon },
            choose: (icon: string) => setByAI({ name: name.trim(), icon }),
          })}
        </Field>
        <Field label="Usually">
          <Segments
            label="How necessary it usually is"
            values={levels}
            value={levels[level]}
            select={(value) => setLevel(levels.indexOf(value))}
          />
        </Field>
        <Checkbox on={fixed} change={setFixed}>
          Count it as a bill, not everyday spending
        </Checkbox>
        <Message>{message || error}</Message>
      </Form>
    </Sheet>
  )
}

export function Categories() {
  const { db, save, error, open } = useApp()
  const archived = db.cats.filter((cat) => cat.archived)
  const setArchived = (item: Category, value: boolean) =>
    save(
      { ...db, cats: db.cats.map((cat) => (cat.id === item.id ? { ...cat, archived: value } : cat)) },
      `${item.name} ${value ? 'put away' : 'is back'}.`,
      editCategoryCommand(item.id, { archived: value })
    )
  return (
    <Sheet
      title="Categories"
      footer={
        <Button tone="primary" size="large" icon="plus" onPress={() => open('category')}>
          New category
        </Button>
      }
    >
      <Form>
        <Text color="muted">The ones you use most come first when you add money.</Text>
        <View>
          {rankCategories(db).map((cat, i) => (
            <RowItem
              key={cat.id}
              first={!i}
              lead={<CategoryTile cat={cat} />}
              title={cat.name}
              text={`${entryCount(cat.count)}, ${levels[cat.level].toLowerCase()}`}
              onPress={() => open('category', { id: cat.id })}
              end={
                <TextButton label={'Archive ' + cat.name} onPress={() => setArchived(cat, true)}>
                  Archive
                </TextButton>
              }
            />
          ))}
        </View>
        {archived.length > 0 && (
          <View>
            <Text kind="headingSmall">Archived</Text>
            {archived.map((cat, i) => (
              <RowItem
                key={cat.id}
                first={!i}
                lead={<CategoryTile cat={cat} />}
                title={cat.name}
                end={
                  <TextButton label={'Restore ' + cat.name} onPress={() => setArchived(cat, false)}>
                    Restore
                  </TextButton>
                }
              />
            ))}
          </View>
        )}
        <Message>{error}</Message>
      </Form>
    </Sheet>
  )
}

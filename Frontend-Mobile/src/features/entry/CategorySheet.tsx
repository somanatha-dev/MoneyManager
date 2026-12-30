import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button, Chip, Chips, IconButton } from '@/components/buttons'
import { RowItem, Tag, Tile } from '@/components/cards'
import { CategoryTile } from '@/components/entries'
import { FindField } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import {
  exactCategory,
  fitsAsName,
  iconChoices,
  matchCategories,
  nameFrom,
  newCategory,
  rankCategories,
} from '@/domain/categories.js'
import { uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { pop } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import type { Category } from '@/types'

/** `kept` are typed words that become the note. */
type Choose = (category: Category, kept?: string) => void
type Fresh = ReturnType<typeof newCategory>

/** A name that is not used yet. The icon follows the name. AI or the person can choose another one. */
function NewCategory({ category, choose }: { category: Fresh; choose: Choose }) {
  const { assist } = useApp()
  const c = useColors()
  const [picked, setPicked] = useState<{ name?: string; icon?: string; byHand?: boolean }>({})
  // On a small phone the button has to stay above the keyboard.
  const { narrow, short } = useLayout()
  const size = short ? 48 : 64
  const { name } = category
  // Another name needs another icon.
  const mine = picked.name === name ? picked : {}
  const icon = mine.icon || category.icon
  return (
    <View style={[styles.fresh, short && styles.freshShort, { backgroundColor: c.raised }]}>
      <View style={styles.freshName}>
        <Animated.View key={icon} entering={pop}>
          <Tile icon={icon} tone={'tint-' + category.tint} size={size} iconSize={size / 2 + 1} weight={1.8} />
        </Animated.View>
        <View style={styles.fill}>
          <Text kind="name" style={{ fontSize: 19, lineHeight: 25 }}>
            {name}
          </Text>
          <Text kind="sub">New category</Text>
        </View>
      </View>
      {assist?.icon?.({
        ...{ name, shown: icon, byItself: !mine.byHand },
        choose: (icon) => setPicked({ name, icon }),
      })}
      <View style={styles.swaps}>
        {!narrow && <Text kind="sub">Or use</Text>}
        {iconChoices(name, category.icon)
          .filter((choice) => choice !== icon)
          .slice(0, 5)
          .map((choice) => (
            <IconButton
              key={choice}
              icon={choice}
              size={20}
              label={'Use the ' + choice + ' icon'}
              background={c.card}
              style={{ borderRadius: 16 }}
              haptic="select"
              onPress={() => setPicked({ name, icon: choice, byHand: true })}
            />
          ))}
      </View>
      <Button tone="primary" onPress={() => choose({ ...category, icon })}>
        {'Use ' + name}
      </Button>
    </View>
  )
}

type SuggestionsProps = { text: string; id: string; choose: Choose }

function Suggestions({ text, id, choose }: SuggestionsProps) {
  const { assist, db } = useApp()
  const ranked = rankCategories(db)
  if (!text.trim())
    return (
      <View>
        <Text kind="sub">Pick one, or type something new like toys.</Text>
        {ranked.map((cat, i) => (
          <RowItem
            key={cat.id}
            first={!i}
            lead={<CategoryTile cat={cat} />}
            title={cat.name}
            text={entryCount(cat.count)}
            onPress={() => choose(cat)}
          />
        ))}
      </View>
    )
  const exact = exactCategory(db, text)
  const found = exact ? ranked.filter((cat) => cat.id === exact.id) : matchCategories(db, text)
  const fresh = newCategory(db, id, nameFrom(text))
  const guess = assist?.guess?.({ text, found, choose: (cat) => choose(cat, text) })
  if (!found.length)
    return (
      <View style={{ gap: 12 }}>
        {guess}
        <NewCategory key={fresh.icon + fresh.id} category={fresh} choose={choose} />
        <Text kind="sub">Or add it to</Text>
        <Chips>
          {ranked.slice(0, 5).map((cat) => (
            <Chip key={cat.id} label={'Add it to ' + cat.name} onPress={() => choose(cat, text)}>
              {cat.name}
            </Chip>
          ))}
        </Chips>
      </View>
    )
  // Several words say more than the category does, so they stay as the note.
  const words = !exact && /\S\s+\S/.test(text.trim()) ? text : ''
  return (
    <View>
      {guess}
      {found.map((cat, i) => (
        <RowItem
          key={cat.id}
          first={!i}
          lead={<CategoryTile cat={cat} />}
          title={cat.name}
          text={'You already have this. ' + entryCount(cat.count)}
          end={<Tag tone="good">Use it</Tag>}
          onPress={() => choose(cat, words)}
        />
      ))}
      {!exact && (
        <RowItem
          lead={<CategoryTile cat={fresh} />}
          title={fresh.name}
          text="Keep it separate, with its own icon"
          end={<Tag>New</Tag>}
          onPress={() => choose(fresh)}
        />
      )}
    </View>
  )
}

/** What the money was for: one of your categories, or a new one that is typed here. */
export function CategorySheet({ choose }: SheetOptions['chooseCategory']) {
  const { db, close } = useApp()
  const [text, setText] = useState('')
  const [id] = useState(uid)
  function accept(category: Category, kept = '') {
    // Only the stored fields travel on. Counts are worked out when they are needed.
    choose(db.cats.find((item) => item.id === category.id) || category, kept.trim())
    close()
  }
  function submit() {
    if (!text.trim()) return
    const known = exactCategory(db, text) || matchCategories(db, text)[0]
    const name = nameFrom(text)
    // A whole sentence is not made into a category by a key. The list below asks where it belongs.
    if (known || fitsAsName(name)) accept(known || newCategory(db, id, name))
  }
  return (
    <Sheet
      title="What was it for?"
      tall
      top={
        <FindField
          label="Find or type something new"
          value={text}
          change={setText}
          autoFocus
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={submit}
        />
      }
    >
      <Suggestions text={text} id={id} choose={accept} />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  fresh: { gap: 14, marginTop: 4, padding: 16, borderRadius: 26 },
  freshShort: { gap: 10, padding: 12 },
  freshName: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  swaps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
})

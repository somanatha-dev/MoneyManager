import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { Button, IconButton } from '@/components/buttons'
import { RowItem, Tag, Tile } from '@/components/cards'
import { CategoryTile } from '@/components/entries'
import { FindField } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { exactCategory, iconChoices, matchCategories, newCategory, rankCategories } from '@/domain/categories.js'
import { uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { pop } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import type { Category } from '@/types'

type Choose = (category: Category) => void
type Fresh = ReturnType<typeof newCategory>

const entryCount = (n: number) => (n === 1 ? '1 entry' : `${n} entries`)

function Thinking({ size }: { size: number }) {
  const beat = useSharedValue(0)
  useEffect(() => {
    beat.set(withRepeat(withTiming(1, { duration: 225 }), -1, true))
  }, [beat])
  const shape = useAnimatedStyle(() => ({
    opacity: 1 - beat.get() * 0.45,
    transform: [{ scale: 1 - beat.get() * 0.06 }],
  }))
  return (
    <Animated.View style={shape}>
      <Tile icon="spark" tone="accent" size={size} iconSize={size / 2 + 1} weight={1.8} />
    </Animated.View>
  )
}

/** A name that is not used yet. The icon follows the name and can be swapped. */
function NewCategory({ category, choose }: { category: Fresh; choose: Choose }) {
  const c = useColors()
  const [picked, pick] = useState<string | null>(null)
  const [thinking, think] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => think(false), 450)
    return () => clearTimeout(timer)
  }, [])
  // On a small phone the button has to stay above the keyboard.
  const { narrow, short } = useLayout()
  const size = short ? 48 : 64
  const icon = picked || category.icon
  return (
    <View style={[styles.fresh, short && styles.freshShort, { backgroundColor: c.raised }]}>
      <View style={styles.freshName}>
        {thinking ? (
          <Thinking size={size} />
        ) : (
          <Animated.View key={icon} entering={pop}>
            <Tile icon={icon} tone={'tint-' + category.tint} size={size} iconSize={size / 2 + 1} weight={1.8} />
          </Animated.View>
        )}
        <View style={styles.fill}>
          <Text kind="name" style={{ fontSize: 19, lineHeight: 25 }}>
            {category.name}
          </Text>
          <View style={styles.freshNote}>
            <Icon name="spark" size={16} color={c.accentText} />
            <Text kind="sub" accessibilityLiveRegion="polite">
              {thinking ? 'Picking an icon' : picked ? 'New, with your icon' : 'New, icon picked for you'}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.swaps}>
        {!narrow && <Text kind="sub">Or use</Text>}
        {iconChoices(category.name, category.icon)
          .filter((name) => name !== icon)
          .slice(0, 5)
          .map((name) => (
            <IconButton
              key={name}
              icon={name}
              size={20}
              label={'Use the ' + name + ' icon'}
              background={c.card}
              style={{ borderRadius: 16 }}
              haptic="select"
              onPress={() => pick(name)}
            />
          ))}
      </View>
      <Button tone="primary" onPress={() => choose({ ...category, icon })}>
        {'Use ' + category.name}
      </Button>
    </View>
  )
}

function Suggestions({ text, id, choose }: { text: string; id: string; choose: Choose }) {
  const { db } = useApp()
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
  const fresh = newCategory(db, id, text)
  if (!found.length) return <NewCategory key={fresh.icon + fresh.id} category={fresh} choose={choose} />
  return (
    <View>
      {found.map((cat, i) => (
        <RowItem
          key={cat.id}
          first={!i}
          lead={<CategoryTile cat={cat} />}
          title={cat.name}
          text={'You already have this. ' + entryCount(cat.count)}
          end={<Tag tone="good">Use it</Tag>}
          onPress={() => choose(cat)}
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
  function accept(category: Category) {
    // Only the stored fields travel on. Counts are worked out when they are needed.
    choose(db.cats.find((item) => item.id === category.id) || category)
    close()
  }
  function submit() {
    if (!text.trim()) return
    accept(exactCategory(db, text) || matchCategories(db, text)[0] || newCategory(db, id, text))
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
  freshNote: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swaps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
})

import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { Enter } from '@/components/Enter'
import { Tile } from '@/components/cards'
import { Input } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { categoryLook, keepPlaces, recentCategories } from '@/domain/categories.js'
import { useApp } from '@/state/app'
import { createStyles, useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { Category } from '@/types'

type Choose = (category: Category) => void
type FieldProps = { category: Category | null; note: string; choose: Choose; setNote: (note: string) => void }

/**
 * "What was it for?" opens the categories on a sheet of their own, so nothing here moves. Once one is
 * chosen, the same field takes a note.
 */
export function CategoryField({ category, note, choose, setNote }: FieldProps) {
  const { open } = useApp()
  const c = useColors()
  const styles = useStyles()
  const pick = () =>
    open('chooseCategory', {
      choose(chosen, words) {
        choose(chosen)
        if (words) setNote(words)
      },
    })
  if (!category)
    return (
      <Press label="What was it for?" shrink={0.985} onPress={pick} style={styles.ask}>
        <Icon name="search" color={c.muted} />
        <Text color="muted" numberOfLines={1} style={styles.askText}>
          What was it for?
        </Text>
        <Icon name="down" size={18} color={c.muted} />
      </Press>
    )
  const { icon, tint } = categoryLook(category)
  return (
    <Input
      label="Note"
      placeholder="Add a note"
      value={note}
      maxLength={100}
      returnKeyType="done"
      change={setNote}
      box={styles.field}
      style={shapes.note}
      start={
        <Enter key={category.id} as="pop" style={shapes.chosen}>
          <Press label={category.name + ', choose something else'} onPress={pick} style={styles.token}>
            <Tile icon={icon} tone={'tint-' + tint} size={33} iconSize={19} weight={2} round />
            <Text kind="name" tight numberOfLines={1} style={shapes.name}>
              {category.name}
            </Text>
            <Icon name="down" size={15} weight={2.2} color={c.muted} />
          </Press>
        </Enter>
      }
    />
  )
}

type TopProps = {
  selected?: string
  choose: Choose
  /** With room for only one row, the others are a swipe away. */
  rows: number
  /** How large each picture is. */
  tile: number
}
export const across = 5
/** What an item needs below its picture: a gap and one line. */
export const nameHeight = 23
export const rowGap = 6

/** The categories used last, the newest first, so the usual ones are one tap away. */
export function TopCategories({ selected, choose, rows, tile }: TopProps) {
  const { db } = useApp()
  const now = recentCategories(db).map(({ id }) => id)
  const [before, setBefore] = useState(now)
  const [room, setRoom] = useState(0)
  const places = keepPlaces(before, now)
  if (places.join() !== before.join()) setBefore(places)
  const all = rows > 1 || places.length <= across
  const shown = places.flatMap((id) => db.cats.find((cat) => cat.id === id) ?? [])
  const items = shown.map((cat) => (
    <TopCategory
      key={cat.id}
      {...{ cat, tile, choose }}
      on={cat.id === selected}
      // On one line half of the next one shows that there are more.
      width={all || !room ? '20%' : room / (across + 0.5)}
    />
  ))
  const label = 'Categories you used last'
  if (all)
    return (
      <View style={shapes.top} accessibilityLabel={label}>
        {items}
      </View>
    )
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={label}
      style={shapes.line}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
    >
      {items}
    </ScrollView>
  )
}

type TopCategoryProps = { cat: Category; on: boolean; tile: number; width: number | '20%'; choose: Choose }
function TopCategory({ cat, on, tile, width, choose }: TopCategoryProps) {
  const c = useColors()
  const { narrow } = useLayout()
  const { icon, tint } = categoryLook(cat)
  const look = on ? { soft: c.select, ink: c.onSelect } : c.tints[tint as keyof typeof c.tints]
  const size = { width: tile, height: tile, borderRadius: tile * 0.365 }
  return (
    <Press
      label={cat.name}
      selected={on}
      haptic="select"
      shrink={0.92}
      onPress={() => choose(cat)}
      style={[shapes.topItem, { width, height: tile + nameHeight }]}
    >
      <View style={[shapes.topTile, size, { backgroundColor: look.soft }]}>
        <Icon name={icon} size={tile * 0.43} color={look.ink} />
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1}
        style={{
          color: on ? c.ink : c.muted,
          fontFamily: on ? fonts.strong : fonts.medium,
          fontSize: narrow ? 11 : 12.6,
          lineHeight: 17,
          letterSpacing: narrow ? -0.35 : -0.2,
        }}
      >
        {cat.name}
      </Text>
    </Press>
  )
}

const shapes = StyleSheet.create({
  chosen: { flexShrink: 1, maxWidth: '62%' },
  name: { flexShrink: 1 },
  note: { minWidth: 84, paddingLeft: 4 },
  top: { flexDirection: 'row', flexWrap: 'wrap', rowGap },
  line: { flexGrow: 0 },
  topItem: { alignItems: 'center', gap: 6, paddingHorizontal: 1 },
  topTile: { alignItems: 'center', justifyContent: 'center' },
})
const useStyles = createStyles((c) => ({
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingHorizontal: 20,
    borderRadius: 28,
    backgroundColor: c.raised,
  },
  askText: { flex: 1, fontSize: 17, lineHeight: 23 },
  field: { height: 56, paddingLeft: 5, borderRadius: 28 },
  token: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 42,
    paddingLeft: 5,
    paddingRight: 11,
    borderRadius: 21,
    backgroundColor: c.card,
  },
}))

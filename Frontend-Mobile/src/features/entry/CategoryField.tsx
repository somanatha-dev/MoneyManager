import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Tile } from '@/components/cards'
import { Input } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { categoryLook, rankCategories } from '@/domain/categories.js'
import { useApp } from '@/state/app'
import { pop } from '@/theme/motion'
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
        <Animated.View key={category.id} entering={pop} style={shapes.chosen}>
          <Press label={category.name + ', choose something else'} onPress={pick} style={styles.token}>
            <Tile icon={icon} tone={'tint-' + tint} size={33} iconSize={19} weight={2} round />
            <Text kind="name" tight numberOfLines={1} style={shapes.name}>
              {category.name}
            </Text>
            <Icon name="down" size={15} weight={2.2} color={c.muted} />
          </Press>
        </Animated.View>
      }
    />
  )
}

/** The five categories with the most entries, so the usual ones are one tap away. */
export function TopCategories({ selected, choose }: { selected?: string; choose: Choose }) {
  const { db } = useApp()
  const c = useColors()
  const { narrow } = useLayout()
  return (
    <View style={shapes.top} accessibilityLabel="Your most used categories">
      {rankCategories(db)
        .slice(0, 5)
        .map((cat) => {
          const { icon, tint } = categoryLook(cat)
          const on = cat.id === selected
          const look = on ? { soft: c.select, ink: c.onSelect } : c.tints[tint as keyof typeof c.tints]
          return (
            <Press
              key={cat.id}
              label={cat.name}
              selected={on}
              haptic="select"
              shrink={0.92}
              onPress={() => choose(db.cats.find((item) => item.id === cat.id) || cat)}
              style={shapes.topItem}
            >
              <View style={[shapes.topTile, { backgroundColor: look.soft }]}>
                <Icon name={icon} size={22} color={look.ink} />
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
        })}
    </View>
  )
}

const shapes = StyleSheet.create({
  chosen: { flexShrink: 1, maxWidth: '62%' },
  name: { flexShrink: 1 },
  note: { minWidth: 84, paddingLeft: 4 },
  top: { flexDirection: 'row', gap: 2 },
  topItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: 7, minHeight: 76 },
  topTile: { width: 52, height: 52, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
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

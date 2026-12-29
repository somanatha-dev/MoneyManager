import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg'
import { Button, TextButton } from '@/components/buttons'
import { glyphs } from '@/components/glyphs.js'
import { RowItem } from '@/components/cards'
import { Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { reviewCommand } from '@/domain/commands.js'
import { categoryLook } from '@/domain/categories.js'
import { during, expenses, inbound, label, names, sum, twelve } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { mix } from '@/theme/colour'
import { pop } from '@/theme/motion'
import { useTheme } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'
import type { Row } from '@/types'

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const dawn = 6 * 60
const gapWorthAsking = 3 * 60

/** The day as an arc from 6 am to midnight. Bigger circles cost more. */
function DayArc({ rows, hidden }: { rows: Row[]; hidden: boolean }) {
  const { db } = useApp()
  const { hero } = useTheme()
  const top = Math.max(1, ...rows.map((row) => row.amount))
  const word = { y: 203, fill: hero.muted, fontSize: 14, fontFamily: fonts.regular }
  return (
    <Svg width="100%" height="100%" viewBox="-16 0 382 208">
      <Path
        d="M17 176A158 146 0 0 1 333 176"
        fill="none"
        stroke={hero.line}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
      {rows.map((row) => {
        const part = Math.max(0, Math.min(1, (minutes(row.time) - dawn) / (24 * 60 - dawn)))
        const angle = Math.PI * (1 - part)
        const x = 175 + 158 * Math.cos(angle)
        const y = 176 - 146 * Math.sin(angle)
        const { icon } = categoryLook(db.cats.find((cat) => cat.id === row.cat))
        return (
          <G key={row.id}>
            <Circle
              cx={x}
              cy={y}
              r={hidden ? 20 : 17 + 11 * Math.sqrt(row.amount / top)}
              fill={mix(hero.spend[0], hero.spend[2], part)}
            />
            <G x={x - 10} y={y - 10} scale={0.8333}>
              <Path
                d={glyphs[icon] || glyphs.tag}
                fill="none"
                stroke={hero.solid}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          </G>
        )
      })}
      <SvgText x={0} {...word}>
        6 am
      </SvgText>
      <SvgText x={350} textAnchor="end" {...word}>
        12 am
      </SvgText>
    </Svg>
  )
}

/** Points at the longest quiet stretch of the day, where something is most likely missing. */
function question(rows: Row[], day: string, today: string) {
  if (!rows.length) return day === today ? 'Nothing is recorded yet.' : 'Nothing is recorded for this day.'
  const times = rows.map((row) => row.time).sort()
  let longest = { gap: 0, from: '', to: '' }
  for (let i = 1; i < times.length; i++) {
    const gap = minutes(times[i]) - minutes(times[i - 1])
    if (gap > longest.gap) longest = { gap, from: times[i - 1], to: times[i] }
  }
  return longest.gap >= gapWorthAsking
    ? `Nothing is recorded between ${twelve(longest.from)} and ${twelve(longest.to)}.`
    : 'Check the list, then you are done.'
}

export function Review({ date, preview }: SheetOptions['review']) {
  const { assist, db, today, open, close, save, fmt, error, snooze, prefs } = useApp()
  const day = date || today
  const rows = during(db.rows, day, day).sort((a, b) => a.time.localeCompare(b.time))
  const spending = expenses(rows)
  // The preview from the reminder settings always shows the question.
  const checked = db.reviewed[day] && !preview
  const title = preview
    ? 'Preview'
    : day === today
      ? 'Tonight'
      : label(day, { weekday: 'short', day: 'numeric', month: 'short' })

  function confirm() {
    if (preview) return close()
    const next = { ...db, reviewed: { ...db.reviewed, [day]: true } }
    if (save(next, spending.length ? 'Day checked.' : 'Nothing spent that day.', reviewCommand(day))) close()
  }

  return (
    <Sheet
      hero
      tall
      title={title}
      footer={
        <>
          <Message>{error}</Message>
          {!checked && (
            <Button tone="primary" size="large" icon="check" onPress={confirm}>
              {spending.length ? 'That’s everything' : 'Nothing spent'}
            </Button>
          )}
          <Button size="large" icon="plus" onPress={() => open('entry', { date: day })}>
            Add something
          </Button>
          {!checked && !preview && day === today && (
            <TextButton style={styles.later} onPress={() => snooze(day)}>
              Ask me again in 15 minutes
            </TextButton>
          )}
        </>
      }
    >
      <Animated.View entering={pop} style={styles.arc}>
        <DayArc rows={spending} hidden={prefs.hidden} />
        <View style={styles.total} pointerEvents="none">
          <Text maxFontSizeMultiplier={1} style={display(52, -0.05, 1.12)}>
            {fmt(sum(spending))}
          </Text>
          <Text kind="sub">{spending.length === 1 ? '1 expense' : (spending.length || 'No') + ' expenses'}</Text>
        </View>
      </Animated.View>
      <Text kind="headline" accessibilityRole="header">
        {checked ? 'This day is done' : spending.length ? 'Is anything missing?' : 'Did you spend anything?'}
      </Text>
      <Text color="muted" style={styles.lede}>
        {checked ? 'You can still add or change something.' : question(spending, day, today)}
      </Text>
      {!checked && !preview && assist?.day?.(day)}
      {rows.map((row, i) => (
        <RowItem
          key={row.id}
          first={!i}
          style={styles.row}
          lead={
            <Text kind="sub" tight style={styles.time}>
              {twelve(row.time)}
            </Text>
          }
          title={row.note || db.cats.find((cat) => cat.id === row.cat)?.name || names[row.type]}
          text={row.type !== 'expense' && names[row.type]}
          amount={fmt(row.amount, inbound(row))}
          onPress={() => open('entry', { id: row.id })}
        />
      ))}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  arc: { width: '100%', maxWidth: 420, aspectRatio: 382 / 208, alignSelf: 'center', marginTop: 4, marginBottom: 18 },
  total: { position: 'absolute', top: '42%', left: 0, right: 0, alignItems: 'center' },
  lede: { marginTop: 4, marginBottom: 12 },
  row: { minHeight: 51 },
  time: { width: 72 },
  later: { alignSelf: 'center' },
})

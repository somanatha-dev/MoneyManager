import { StyleSheet, View } from 'react-native'
import { MonthButton } from '@/components/Page'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { datePart } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'

type BlockProps = {
  tone: 'everyday' | 'bills' | 'invested' | 'open'
  name: string
  value: string
  text?: string
  size: number
  onPress: () => void
}

function Block({ tone, name, value, text, size, onPress }: BlockProps) {
  const c = useColors()
  const { fill, ink } = tone === 'open' ? { fill: c.card, ink: c.ink } : c.blocks[tone]
  return (
    <Press
      shrink={0.985}
      label={[name, value, text].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[
        styles.block,
        { flexGrow: size, backgroundColor: fill },
        tone === 'open' && { boxShadow: `inset 0 0 0 1px ${c.edge}` },
      ]}
    >
      <Text numberOfLines={2} style={[styles.name, { color: ink }]}>
        {name}
      </Text>
      <View>
        <Text numberOfLines={1} adjustsFontSizeToFit tight style={[display(28, -0.035, 1.15), { color: ink }]}>
          {value}
        </Text>
        {text && <Text style={[styles.text, { color: ink }]}>{text}</Text>}
      </View>
    </Press>
  )
}

/** The salary as four blocks. Their sizes follow the amounts. */
export function Blocks() {
  const { data, rate, month, today, fmt, open, prefs } = useApp()
  const salary = rate.salary || 0
  const planned = !!salary && data.budget != null
  const budget = data.budget ?? 0
  const reserve = Math.min(data.reserved, budget)
  const everyday = budget - reserve
  const rest = salary - budget - data.invest
  const size = (value: number) => (prefs.hidden ? 1 : Math.max(0.01, (Math.max(0, value) / salary) * 100))
  const editLimit = () => open('budget')
  return (
    <View>
      <View style={styles.title}>
        <View style={styles.fill}>
          <Text kind="headline" accessibilityRole="header">
            {planned ? `Where ${fmt(salary)} goes` : 'Make a plan for the month'}
          </Text>
          <Text color="muted" style={{ marginTop: 2 }}>
            {planned ? 'Tap a block to change it.' : 'Two numbers are enough to start.'}
          </Text>
        </View>
        {month !== datePart(today) && <MonthButton />}
      </View>
      {planned ? (
        <View style={styles.blocks}>
          <View style={[styles.column, { flexGrow: size(budget) }]}>
            <Block
              tone="everyday"
              name="Everyday"
              value={fmt(everyday)}
              text={fmt(data.everyday) + ' used'}
              size={size(everyday)}
              onPress={editLimit}
            />
            {reserve > 0 && (
              <Block tone="bills" name="Rent and bills" value={fmt(reserve)} size={size(reserve)} onPress={editLimit} />
            )}
          </View>
          <View style={[styles.column, { flexGrow: size(salary - budget) }]}>
            {data.invest > 0 && (
              <Block
                tone="invested"
                name="Invested"
                value={fmt(data.invest)}
                size={size(data.invest)}
                onPress={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
              />
            )}
            <Block
              tone="open"
              name={rest < 0 ? 'More than your salary' : 'Not planned yet'}
              value={fmt(Math.abs(rest))}
              size={size(rest)}
              onPress={() => (data.invest ? editLimit() : open('entry', { type: 'invest' }))}
            />
          </View>
        </View>
      ) : (
        <View style={[styles.blocks, { height: 180 }]}>
          <View style={[styles.column, { flexGrow: 1 }]}>
            <Block
              tone="everyday"
              name="Salary"
              value={salary ? fmt(salary) : 'Set it'}
              size={1}
              onPress={() => open('salary')}
            />
          </View>
          <View style={[styles.column, { flexGrow: 1 }]}>
            <Block
              tone="bills"
              name="Spending limit"
              value={data.budget == null ? 'Set it' : fmt(data.budget)}
              size={1}
              onPress={editLimit}
            />
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
  blocks: { flexDirection: 'row', gap: 5, height: 320, overflow: 'hidden', borderRadius: 30 },
  column: { flexBasis: 0, flexShrink: 1, gap: 5, minWidth: '41%' },
  block: {
    flexBasis: 0,
    flexShrink: 1,
    justifyContent: 'space-between',
    gap: 4,
    minHeight: 88,
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 6,
  },
  name: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 20 },
  text: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
})

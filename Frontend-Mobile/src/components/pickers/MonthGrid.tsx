import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { datePart, label, pad } from '@/domain/model.js'
import { useColors } from '@/theme/ThemeProvider'
import { Press } from '../Press'
import { Stepper } from '../controls'
import { Text } from '../Text'

type MonthGridProps = { value: string; choose: (month: string) => void; min?: string; max?: string }

/** Twelve months of one year. `min` and `max` can be days or months. */
export function MonthGrid({ value, choose, min = '2000-01', max = '2099-12' }: MonthGridProps) {
  const c = useColors()
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  const [first, last] = [datePart(min), datePart(max)]
  const off = (month: string) => month > last || month < first
  return (
    <View style={{ gap: 16 }}>
      <Stepper
        lessLabel="Earlier year"
        moreLabel="Later year"
        atStart={year <= Number(first.slice(0, 4))}
        atEnd={year >= Number(last.slice(0, 4))}
        less={() => setYear(year - 1)}
        more={() => setYear(year + 1)}
      >
        {String(year)}
      </Stepper>
      <View style={styles.grid}>
        {[0, 4, 8].map((start) => (
          <View key={start} style={styles.row}>
            {Array.from({ length: 4 }, (_, i) => `${year}-${pad(start + i + 1)}`).map((month) => {
              const on = month === value
              return (
                <Press
                  key={month}
                  label={label(month, { month: 'long', year: 'numeric' })}
                  selected={on}
                  disabled={off(month)}
                  haptic="select"
                  onPress={() => choose(month)}
                  style={[styles.month, { backgroundColor: on ? c.select : off(month) ? undefined : c.raised }]}
                >
                  <Text
                    kind="label"
                    style={{ color: on ? c.onSelect : off(month) ? c.muted : c.ink, opacity: off(month) ? 0.55 : 1 }}
                  >
                    {label(month, { month: 'short' }).slice(0, 3)}
                  </Text>
                </Press>
              )
            })}
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  month: { flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
})

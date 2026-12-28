import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { pad } from '@/domain/model.js'
import { feel } from '@/lib/haptics'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { Button } from '../buttons'
import { Press } from '../Press'
import { Sheet } from '../Sheet'
import { Text } from '../Text'

const row = 48
const hours = Array.from({ length: 12 }, (_, i) => String(i || 12))
const minutes = Array.from({ length: 60 }, (_, i) => pad(i))
const halves = ['am', 'pm']

type WheelProps = { label: string; list: string[]; index: number; change: (index: number) => void }

/** A list that always stops with one item in the middle. */
function Wheel({ label, list, index, change }: WheelProps) {
  const c = useColors()
  const view = useRef<ComponentRef<typeof ScrollView>>(null)
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [start] = useState(index)
  useEffect(() => {
    // Not every platform starts at `contentOffset`.
    const timer = setTimeout(() => view.current?.scrollTo({ y: start * row, animated: false }), 0)
    return () => clearTimeout(timer)
  }, [start])

  function onScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.max(0, Math.min(list.length - 1, Math.round(nativeEvent.contentOffset.y / row)))
    clearTimeout(settle.current)
    settle.current = setTimeout(() => {
      if (next !== index) {
        feel.select()
        change(next)
      }
    }, 60)
  }
  const go = (next: number) => {
    if (next < 0 || next >= list.length) return
    view.current?.scrollTo({ y: next * row, animated: true })
    change(next)
  }
  return (
    <View
      style={styles.wheel}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: list[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => go(index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      <ScrollView
        ref={view}
        contentOffset={{ x: 0, y: start * row }}
        snapToInterval={row}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        nestedScrollEnabled
        onScroll={onScroll}
        contentContainerStyle={{ paddingVertical: row * 2 }}
      >
        {list.map((text, i) => (
          <Press key={text} onPress={() => go(i)} style={styles.item}>
            <Text
              tight
              style={[display(24, -0.02), { color: i === index ? c.ink : c.muted, opacity: i === index ? 1 : 0.6 }]}
            >
              {text}
            </Text>
          </Press>
        ))}
      </ScrollView>
    </View>
  )
}

export function TimeSheet({ title, value, choose }: SheetOptions['time']) {
  const { close } = useApp()
  const c = useColors()
  const [time, setTime] = useState(value || '12:00')
  const [h, m] = time.split(':').map(Number)
  const set = (hour: number, minute: number) => setTime(pad(hour) + ':' + pad(minute))
  return (
    <Sheet
      title={title}
      footer={
        <Button
          tone="primary"
          size="large"
          onPress={() => {
            choose(time)
            close()
          }}
        >
          Set time
        </Button>
      }
    >
      <View style={styles.wheels}>
        <View pointerEvents="none" style={[styles.band, { backgroundColor: c.raised }]} />
        <Wheel label="Hour" list={hours} index={h % 12} change={(i) => set((h >= 12 ? 12 : 0) + i, m)} />
        <Wheel label="Minute" list={minutes} index={m} change={(i) => set(h, i)} />
        <Wheel
          label="Morning or evening"
          list={halves}
          index={h >= 12 ? 1 : 0}
          change={(i) => set((h % 12) + i * 12, m)}
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  wheels: { flexDirection: 'row', height: row * 5, maxWidth: 340, width: '100%', alignSelf: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: row * 2, height: row, borderRadius: 18 },
  wheel: { flex: 1 },
  item: { height: row, alignItems: 'center', justifyContent: 'center' },
})

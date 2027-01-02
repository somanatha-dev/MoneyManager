import { useRef, type ComponentRef } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Card } from '@/components/cards'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { apartAction, apartText, apartTitle } from '@/domain/control.js'
import { addShort, addTitle, circlesTitle, lineOf, type Listed } from '@/domain/several.js'
import { several } from '@/state/account'
import { useApp } from '@/state/app'
import { usePrepared, useSeveral } from '@/state/useSeveral'
import { useColors } from '@/theme/ThemeProvider'
import { Circle } from './Circle'
import { openFrom } from './Picker'

const size = 62

function Small({ item, on, gone }: { item: Listed; on: boolean; gone: boolean }) {
  const c = useColors()
  const box = useRef<ComponentRef<typeof View>>(null)
  const line = on ? 'Open now' : lineOf(item)
  return (
    <Press
      label={on ? item.name + ', open now' : ['Switch to ' + item.name, line].filter(Boolean).join(', ')}
      haptic={on ? undefined : 'tap'}
      selected={on}
      disabled={on}
      shrink={0.93}
      style={styles.one}
      onPress={() => openFrom(box.current, item.id, true)}
    >
      <View style={[styles.edge, { borderColor: on ? c.accent : 'transparent' }]}>
        {/* Once it is on its way to the middle, it is not here any more. */}
        <View ref={box} collapsable={false} style={gone && styles.gone}>
          <Circle item={item} size={size} ground={c.card} />
        </View>
      </View>
      <Text center kind="label" color="ink" numberOfLines={1} style={styles.name}>
        {item.name}
      </Text>
      <Text center kind="small" color={on ? 'accentText' : 'muted'} numberOfLines={1} style={styles.name}>
        {line || ' '}
      </Text>
    </Press>
  )
}

/** The accounts on this phone. One tap opens another, and nobody has to sign out. */
export function Accounts() {
  const { list, open, going } = useSeveral()
  const c = useColors()
  usePrepared()
  return (
    <Card style={styles.card}>
      <Text kind="heading" accessibilityRole="header" style={styles.title}>
        {circlesTitle(list)}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {list.map((item) => (
          <Small key={item.id} item={item} on={item.id === open} gone={item.id === going} />
        ))}
        {!several.isFull() && (
          <Press label={addTitle} haptic="tap" shrink={0.93} style={styles.one} onPress={several.add}>
            <View style={[styles.edge, { borderColor: 'transparent' }]}>
              <View style={[styles.plus, { borderColor: c.muted, backgroundColor: c.raised }]}>
                <Icon name="plus" size={25} color={c.ink} />
              </View>
            </View>
            <Text center kind="label" color="ink" numberOfLines={1} style={styles.name}>
              {addShort}
            </Text>
          </Press>
        )}
      </ScrollView>
    </Card>
  )
}

/** For a super admin from before version 3, whose money is still in the same account. */
export function Separate() {
  const { open } = useApp()
  return (
    <Card style={{ gap: 12 }}>
      <Text kind="heading" accessibilityRole="header">
        {apartTitle}
      </Text>
      <Text color="muted">{apartText}</Text>
      <Button tone="primary" size="large" icon="userPlus" onPress={() => open('separate')}>
        {apartAction}
      </Button>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 0, paddingBottom: 14 },
  title: { paddingHorizontal: 20 },
  row: { gap: 6, paddingHorizontal: 12, paddingTop: 12 },
  one: { width: 88, alignItems: 'center', borderRadius: 20, paddingVertical: 4 },
  edge: { padding: 3, borderWidth: 2.5, borderRadius: 40, marginBottom: 5 },
  gone: { opacity: 0 },
  name: { alignSelf: 'stretch' },
  plus: {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
})

import { StyleSheet, View } from 'react-native'
import { Avatar, RowItem } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Icon } from '@/components/Icon'
import { Text } from '@/components/Text'
import { initials, personStatus } from '@/domain/people.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Person } from '@/types'
import { useAccess } from './useAccess'

export function PersonRow({ person, first }: { person: Person; first?: boolean }) {
  const { open } = useApp()
  const toggle = useAccess()
  return (
    <RowItem
      first={first}
      style={{ minHeight: 72 }}
      lead={<Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />}
      title={person.name}
      text={personStatus(person)}
      onPress={() => open('person', { id: person.id })}
      end={<Switch on={person.on} label={person.name + ' can sign in'} change={() => toggle(person)} />}
    />
  )
}

export function Faces({ people }: { people: Person[] }) {
  const { card } = useColors()
  return (
    <View style={styles.faces} aria-hidden importantForAccessibility="no-hide-descendants">
      {people.slice(0, 5).map((person, i) => (
        <View key={person.id} style={[styles.face, { borderColor: card }, i > 0 && styles.over]}>
          <Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />
        </View>
      ))}
    </View>
  )
}

/** A promise that belongs to the page, in a box of its own. */
export function Promised({ icon, children }: { icon: string; children: string }) {
  const c = useColors()
  return (
    <View style={[styles.note, { backgroundColor: c.raised }]}>
      <Icon name={icon} size={21} color={c.accentText} />
      <Text style={styles.noteText}>{children}</Text>
    </View>
  )
}
export const PrivacyNote = () => (
  <Promised icon="shield">You decide who can sign in. Their entries and balances stay private to them.</Promised>
)

const styles = StyleSheet.create({
  faces: { flexDirection: 'row' },
  face: { borderWidth: 3, borderRadius: 25 },
  over: { marginLeft: -12 },
  note: { flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 21 },
})

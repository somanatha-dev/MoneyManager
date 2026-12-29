import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Avatar } from '@/components/cards'
import { Field, Input } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName, givenText, initials } from '@/domain/people.js'
import { useApp } from '@/state/app'
import { pop } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import type { Person } from '@/types'
import { CopyButton } from './CopyButton'

type GivenProps = { person: Person; password: string; title: string; headline: string }

/** The password someone was given. The server only keeps a scrambled form of it, so this is the one time it shows. */
export function Given({ person, password, title, headline }: GivenProps) {
  const { close } = useApp()
  const c = useColors()
  const name = firstName(person.name)
  return (
    <Sheet
      title={title}
      footer={
        <Buttons>
          <CopyButton grow tone="primary" size="large" text={givenText(person, password)}>
            Copy both
          </CopyButton>
          <Button grow size="large" onPress={() => close()}>
            Done
          </Button>
        </Buttons>
      }
    >
      <View style={styles.ready}>
        <Animated.View entering={pop}>
          <Avatar name={initials(person.name)} tint={person.tint} size={84} />
          <View style={[styles.tick, { backgroundColor: c.good, borderColor: c.sheet }]}>
            <Icon name="check" size={18} weight={2.8} color={c.sheet} />
          </View>
        </Animated.View>
        <Text kind="headline" center style={{ marginTop: 14 }}>
          {headline}
        </Text>
        <Text color="muted" center style={styles.text}>
          Give these to {name}. The password is shown only now, and {name} replaces it with their own when they sign in.
        </Text>
        <View style={[styles.given, { backgroundColor: c.raised }]}>
          <View>
            <Text kind="sub">Email</Text>
            <Text selectable style={styles.value}>
              {person.email}
            </Text>
          </View>
          <View>
            <Text kind="sub">Password</Text>
            <Text selectable style={styles.value}>
              {password}
            </Text>
          </View>
        </View>
      </View>
    </Sheet>
  )
}

/** A password can be made up, which is safer, or typed. */
export function OwnPassword({ value, change }: { value: string | null; change: (text: string) => void }) {
  if (value === null)
    return (
      <TextButton icon="key" style={styles.type} onPress={() => change('')}>
        Type the password myself
      </TextButton>
    )
  return (
    <Field label="Password">
      <Input
        label="Password"
        autoFocus
        value={value}
        maxLength={128}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        placeholder="At least 8 characters"
        returnKeyType="done"
        change={change}
      />
    </Field>
  )
}

const styles = StyleSheet.create({
  ready: { alignItems: 'center' },
  tick: {
    position: 'absolute',
    right: -8,
    bottom: -6,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { marginTop: 8, marginBottom: 16 },
  given: { alignSelf: 'stretch', gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22 },
  value: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 25 },
  type: { alignSelf: 'flex-start' },
})

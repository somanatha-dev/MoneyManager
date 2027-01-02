// Whether it may be counted which parts of the app somebody uses. Without an answer nothing is.
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Card } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Text } from '@/components/Text'
import { countAnswered, countName, countNo, countText, countTitle, countYes } from '@/domain/counted.js'
import { useApp } from '@/state/app'

/** On Home, once. */
export function CountCard() {
  const { changePrefs, setToast, open } = useApp()
  const answer = (counted: boolean) => () => {
    changePrefs({ counted })
    setToast({ message: countAnswered(counted) })
  }
  return (
    <Card style={styles.card}>
      <View>
        <Text kind="heading" accessibilityRole="header">
          {countTitle}
        </Text>
        <Text kind="sub">{countText}</Text>
        <View style={styles.more}>
          <TextButton onPress={() => open('privacy')}>Read more</TextButton>
        </View>
      </View>
      <Buttons>
        <Button grow size="large" onPress={answer(false)}>
          {countNo}
        </Button>
        <Button grow tone="primary" size="large" onPress={answer(true)}>
          {countYes}
        </Button>
      </Buttons>
    </Card>
  )
}

export function CountSwitch() {
  const { prefs, changePrefs } = useApp()
  const on = prefs.counted === true
  return <Switch on={on} label={countName} change={() => changePrefs({ counted: !on })} />
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  more: { flexDirection: 'row' },
})

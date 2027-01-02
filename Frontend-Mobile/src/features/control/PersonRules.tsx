import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName } from '@/domain/people.js'
import { current, hasRules, numbers, offText, switches, usedText } from '@/domain/rules.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { NumberRow } from './NumberRow'
import { useRules } from './useRules'

const title = 'Limits and switches'

/** What one person can use, and how often. It begins with what everyone has. */
export function PersonRules({ id }: { id: string }) {
  const { accounts, today } = useApp()
  const { line } = useColors()
  const { all, own, usedBy, problem, change, same } = useRules(id)
  const person = accounts.people.find((item) => item.id === id)
  const used = usedBy[id]
  if (!person || !all || !own[id] || !used)
    return (
      <Sheet title={title}>
        <Text color="muted">{person ? problem || 'Looking it up' : 'This account is gone.'}</Text>
      </Sheet>
    )
  const mine = current(own[id], today)
  const name = firstName(person.name)
  return (
    <Sheet title={title}>
      <Form>
        <Text kind="sub">Only for {name}. Whatever you leave alone stays as it is for everyone.</Text>
        {switches.map((item, i) => {
          const off = mine.off[item.id]
          const text = off ? offText(off) : all.off[item.id] ? 'Off for everyone right now' : 'On'
          return (
            <View key={item.id} style={i > 0 && [styles.next, { borderTopColor: line }]}>
              <RowItem
                first
                style={styles.row}
                title={item.name}
                text={text}
                end={
                  <Switch
                    on={!off}
                    label={`${item.name} for ${name}`}
                    change={() => void change({ switch: item.id, on: !!off })}
                  />
                }
              />
              {!off &&
                item.numbers.map((number) => {
                  const value = mine.most[number] ?? all.most[number] ?? numbers[number].most
                  return (
                    <NumberRow
                      key={number}
                      number={number}
                      name={numbers[number].name}
                      text={usedText(number, used[number] ?? 0, value)}
                      value={value}
                      highest={numbers[number].highest}
                      change={(most) => void change({ number, most })}
                    />
                  )
                })}
            </View>
          )
        })}
        {hasRules(mine) && (
          <Button size="large" onPress={same}>
            Same as everyone
          </Button>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  next: { paddingTop: 12, borderTopWidth: 1 },
  row: { minHeight: 52 },
})

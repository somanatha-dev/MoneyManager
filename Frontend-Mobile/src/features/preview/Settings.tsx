import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Field, Form, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { scenarios } from './sample.js'
import { usePreview, type Options } from './usePreview'

const switches: [key: keyof Options, title: string][] = [
  ['assistance', 'Assistance'],
  ['categoryHints', 'Category suggestions'],
  ['insights', 'Home observations'],
  ['recurring', 'Recurring suggestions'],
]

function RememberedCategories() {
  const { rules, setRules, db } = usePreview()
  const forget = (term: string) => setRules(Object.fromEntries(Object.entries(rules).filter(([key]) => key !== term)))
  return (
    <View style={{ gap: 6 }}>
      <Text kind="headingSmall">Remembered categories</Text>
      {!Object.keys(rules).length && <Text kind="sub">Correct a suggestion on an entry to remember it here.</Text>}
      {Object.entries(rules).map(([term, id]) => (
        <View style={styles.rule} key={term}>
          <Field label={term} style={{ flex: 1 }}>
            <Select
              label={term}
              value={id}
              options={db.cats
                .filter((cat) => !cat.archived || cat.id === id)
                .map((cat) => ({ value: cat.id, title: cat.name + (cat.archived ? ' (archived)' : '') }))}
              change={(cat) => setRules({ ...rules, [term]: cat })}
            />
          </Field>
          <TextButton label={'Forget ' + term} onPress={() => forget(term)} style={{ minHeight: 52 }}>
            Remove
          </TextButton>
        </View>
      ))}
    </View>
  )
}

function StartOver() {
  const { scenario: current, reset, chats } = usePreview()
  const [scenario, setScenario] = useState(current)
  const [pending, setPending] = useState<'' | 'history' | 'reset'>('')
  const resetting = pending === 'reset'
  function proceed() {
    if (resetting) return reset(scenario)
    chats.clear()
    setPending('')
  }
  return (
    <>
      <Field label="Sample scenario" hint="Your own workspaces are not changed.">
        <Select
          label="Sample scenario"
          value={scenario}
          options={scenarios.map((name) => ({ value: name, title: name }))}
          change={(name) => {
            setScenario(name)
            setPending('')
          }}
        />
      </Field>
      {!!pending && (
        <Text>
          {resetting ? `Discard preview changes and open ${scenario}?` : 'Delete all conversations and drafts?'}
        </Text>
      )}
      <Buttons>
        <Button grow onPress={() => setPending(pending ? '' : 'history')}>
          {pending ? 'Cancel' : 'Clear history'}
        </Button>
        <Button grow tone={pending ? 'primary' : 'plain'} onPress={pending ? proceed : () => setPending('reset')}>
          {pending ? (resetting ? 'Confirm reset' : 'Confirm clear') : 'Reset preview'}
        </Button>
      </Buttons>
    </>
  )
}

export function Settings() {
  const { active, options, changeOptions, panel, open, navigate } = usePreview()
  const shortcuts: [title: string, onPress: () => void][] = [
    ['Look around the sample app', () => navigate('Home')],
    ['Search entries', () => open('search')],
    ['Arrange Home', () => open('custom')],
    ['Categories', () => open('categories')],
    ['Nightly review', () => open('reminder')],
  ]
  return (
    <Sheet title="AI preview">
      <Form gap={20}>
        <Text color="muted">
          A made-up ledger on 27 Dec 2026, 9:30 pm. Answers are scripted, in English. Changes and conversations are lost
          when you leave, reset or close the app.
        </Text>
        {active && (
          <Button tone="primary" size="large" icon="spark" onPress={() => panel({ view: 'setup' })}>
            Set up from a sentence
          </Button>
        )}
        <View>
          {switches
            .filter(([key]) => active || key === 'assistance')
            .map(([key, title], i) => (
              <RowItem
                key={key}
                first={!i}
                title={title}
                style={styles.row}
                end={<Switch on={options[key]} label={title} change={() => changeOptions({ [key]: !options[key] })} />}
              />
            ))}
        </View>
        <RememberedCategories />
        <View>
          {shortcuts.map(([title, onPress], i) => (
            <RowItem key={title} first={!i} title={title} arrow onPress={onPress} style={styles.row} />
          ))}
        </View>
        <StartOver />
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 56 },
  rule: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
})

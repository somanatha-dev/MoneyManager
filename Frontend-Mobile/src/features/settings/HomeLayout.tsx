import { useState } from 'react'
import { View } from 'react-native'
import { Button, Buttons } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Segments, Switch } from '@/components/controls'
import { Field, Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { chartModes, homeDefaults, useApp } from '@/state/app'
import type { Preferences } from '@/types'

type Layout = Pick<Preferences, 'chart' | 'dayFirst' | 'showDay' | 'showInsights'>
const positions = ['Next bills', 'Today’s entries'] as const
const toggles = [
  ['showDay', 'Today’s entries', 'The list for the day'],
  ['showInsights', 'Things to check', 'Late bills, salary and empty days'],
] as const

export function HomeLayout() {
  const { prefs, changePrefs, close } = useApp()
  const { chart, dayFirst, showDay, showInsights } = prefs
  const [draft, setDraft] = useState<Layout>({ chart, dayFirst, showDay, showInsights })
  const change = (patch: Partial<Layout>) => setDraft((old) => ({ ...old, ...patch }))
  return (
    <Sheet
      title="Your Home page"
      footer={
        <Buttons>
          <Button grow onPress={() => setDraft(homeDefaults)}>
            Reset
          </Button>
          <Button
            grow
            tone="primary"
            onPress={() => {
              changePrefs(draft)
              close()
            }}
          >
            Save
          </Button>
        </Buttons>
      }
    >
      <Form>
        <Field label="Chart">
          <Segments
            label="Chart"
            values={chartModes}
            value={draft.chart}
            select={(value) => change({ chart: value })}
          />
        </Field>
        <View>
          {toggles.map(([key, name, text], i) => (
            <RowItem
              key={key}
              first={!i}
              title={name}
              text={text}
              end={<Switch on={draft[key]} label={name} change={() => change({ [key]: !draft[key] })} />}
            />
          ))}
        </View>
        <Field label="Show first">
          <Segments
            label="Which card comes first"
            values={positions}
            value={positions[draft.dayFirst ? 1 : 0]}
            select={(value) => change({ dayFirst: value === positions[1] })}
          />
        </Field>
      </Form>
    </Sheet>
  )
}

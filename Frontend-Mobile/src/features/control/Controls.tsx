import { StyleSheet, View } from 'react-native'
import { Button, Chip, Chips } from '@/components/buttons'
import { Avatar, Card, RowItem, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Text } from '@/components/Text'
import { initials } from '@/domain/people.js'
import {
  numbers,
  nowText,
  offChoices,
  offText,
  rulesText,
  rulesTitle,
  switches,
  type NumberId,
  type Rules,
} from '@/domain/rules.js'
import { Promised } from '@/features/profile/PersonRow'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { ControlPage } from './ControlPage'
import { NumberRow } from './NumberRow'
import { useRules } from './useRules'

type State = ReturnType<typeof useRules> & { all: Rules }

/** One number: what each person has, and what everybody has together where that is limited as well. */
function Numbers({ id, state: { all, used, change } }: { id: NumberId; state: State }) {
  const { line } = useColors()
  const { name, text, most, highest, total, highestTotal } = numbers[id]
  return (
    <View style={[styles.numbers, { borderTopColor: line }]}>
      <Text kind="headingSmall" accessibilityRole="header">
        {name}
      </Text>
      <Text kind="sub">{text}</Text>
      <NumberRow
        number={id}
        name="Each account"
        value={all.most[id] ?? most}
        highest={highest}
        change={(value) => void change({ number: id, most: value })}
      />
      {total && highestTotal && (
        <NumberRow
          number={id}
          name="All together"
          text={`${used?.[id] ?? 0} used ${nowText(id)}`}
          value={all.total[id] ?? total}
          highest={highestTotal}
          change={(value) => void change({ number: id, total: value })}
        />
      )}
    </View>
  )
}

function SwitchCard({ item, state }: { item: (typeof switches)[number]; state: State }) {
  const { today } = useApp()
  const { id, name, icon, text } = item
  const { all, change } = state
  const off = all.off[id]
  return (
    <Card>
      <RowItem
        first
        lead={<Tile icon={icon} tone={off ? 'plain' : 'good'} />}
        title={name}
        text={off ? offText(off) : text}
        end={<Switch on={!off} label={name + ' for everyone'} change={() => void change({ switch: id, on: !!off })} />}
      />
      {off ? (
        <Chips style={styles.chips}>
          {offChoices(today).map(({ name: choice, until }) => (
            <Chip
              key={choice}
              on={off.until === until}
              onPress={() => {
                if (off.until !== until) void change({ switch: id, on: false, ...(until ? { until } : {}) })
              }}
            >
              {choice}
            </Chip>
          ))}
        </Chips>
      ) : (
        item.numbers.map((number) => <Numbers key={number} id={number} state={state} />)
      )}
    </Card>
  )
}

/** Those who do not have what everyone has. */
function Different({ own }: { own: Record<string, Rules> }) {
  const { accounts, today, open } = useApp()
  const people = accounts.people.filter((person) => !person.erasedOn && rulesText(own[person.id], today))
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Different for some
      </Text>
      {people.map((person, i) => (
        <RowItem
          key={person.id}
          first={!i}
          arrow
          lead={<Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />}
          title={person.name}
          text={rulesText(own[person.id], today)}
          onPress={() => open('personRules', { id: person.id })}
        />
      ))}
      {!people.length && (
        <Text kind="sub">Everybody has the same. To change it for one person, open them under People.</Text>
      )}
    </Card>
  )
}

/** What people can use, and how often. What they do with it is not here, and nowhere else. */
export function Controls() {
  const { today, open } = useApp()
  const state = useRules()
  const { all, own, problem } = state
  return (
    <ControlPage
      title="Controls"
      text={rulesTitle(all, today) || problem || 'Looking it up'}
      parts={[
        ...switches.map((item) => all && { key: item.id, node: <SwitchCard item={item} state={{ ...state, all }} /> }),
        all && { key: 'different', side: 'right', node: <Different own={own} /> },
        all && {
          key: 'promise',
          side: 'right',
          node: <Promised icon="wallet">Saving entries and the backup can never be switched off or limited.</Promised>,
        },
        all && {
          key: 'changes',
          side: 'right',
          node: (
            <Button size="large" icon="clock" onPress={() => open('history')}>
              Changes
            </Button>
          ),
        },
      ]}
    />
  )
}

const styles = StyleSheet.create({
  numbers: { marginTop: 14, paddingTop: 14, borderTopWidth: 1 },
  chips: { flexWrap: 'wrap', marginTop: 10 },
})

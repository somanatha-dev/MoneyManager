import { useIsFocused } from 'expo-router'
import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Button, Links, TextButton } from '@/components/buttons'
import { Card, CardHead, Note, Tag, Tile, type TileTone } from '@/components/cards'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { datePart } from '@/domain/model.js'
import { useApp, type Assist } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { useConnected } from './connected'
import { Say } from './parts'
import type { InsightData } from './types'
import { useInsights } from './useInsights.js'
import { useSmallQuestion } from './useSmallQuestion'
import { aiLabel, insightProblem, ledes, switchedOff, whyNot } from './words.js'

// Where AI shows itself: whether it is on, what it wrote, and what it can be asked for on other screens.

export const AITag = ({ children }: { children: string }) => (
  <View style={styles.start}>
    <Tag tone="accent" icon="spark">
      {children}
    </Tag>
  </View>
)

export function Waiting({ children }: { children: string }) {
  const { muted } = useColors()
  return (
    <View style={styles.waiting} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={muted} />
      <Text kind="sub">{children}</Text>
    </View>
  )
}

/** Says whether AI answers here. A tap leads to where that can be changed. */
export function AIStatus() {
  const { state, info, panel } = useConnected()
  if (!state) return null
  return (
    <Press
      label={aiLabel(info) + '. Assistant settings'}
      onPress={() => panel({ view: 'settings' })}
      style={styles.status}
    >
      <Tag tone={state === 'on' ? 'accent' : undefined} icon="spark">
        {aiLabel(info)}
      </Tag>
    </Press>
  )
}

/** Why AI does not answer yet, with the next step for whoever can take it. Nothing once it is on. */
export function AIOffer({ children }: { children?: string }) {
  const { state, info, panel } = useConnected()
  const { accentSoft } = useColors()
  if (!state || state === 'on') return null
  // The server only sends this to the super admin, who can do something about it.
  const hint = info?.cloud.hint
  return (
    <View style={[styles.offer, { backgroundColor: accentSoft }]}>
      <Text>{switchedOff(info) || children || ledes[state]}</Text>
      {!!hint && <Text kind="small">{`Only you see this, as the super admin. ${hint}`}</Text>}
      {state === 'offer' && (
        <Button size="small" icon="spark" onPress={() => panel({ view: 'settings' })} style={styles.start}>
          Switch on AI
        </Button>
      )}
    </View>
  )
}

/**
 * Lets AI choose the picture of a new category. `choose` gets the icon. Until then the usual one stays. `shown` is
 * the picture now, and `byItself` is false once a person chose one.
 */
export function IconHelp({ name, shown, byItself, choose }: Parameters<NonNullable<Assist['icon']>>[0]) {
  const { chats } = useConnected()
  const { look, waiting, reply } = useSmallQuestion({
    ...{ text: name.trim(), byItself, ask: chats.icon },
    done: ({ icon }) => icon && choose(icon),
  })
  if (waiting) return <Waiting>AI is picking an icon…</Waiting>
  if (reply?.icon && reply.icon === shown) return <AITag>Icon picked by AI</AITag>
  if (reply && !reply.icon)
    return (
      <Text kind="sub" accessibilityLiveRegion="polite">
        {reply.problem && reply.problem !== 'invalid'
          ? whyNot(reply.problem)
          : 'AI found no better icon. This one stays.'}
      </Text>
    )
  return (
    look && (
      <TextButton icon="spark" onPress={look}>
        Pick an icon with AI
      </TextButton>
    )
  )
}

const kinds: Record<InsightData['kind'], [icon: string, tone: TileTone, title: string]> = {
  good: ['check', 'good', 'Going well'],
  watch: ['eye', 'accent', 'Keep an eye on'],
  idea: ['spark', 'accent', 'An idea'],
}

/** `short` leaves out the figures behind it. */
function Insight({ kind, text, possible, figures, short }: InsightData & { short?: boolean }) {
  const { fmt } = useApp()
  const { panel } = useConnected()
  const { line } = useColors()
  const [icon, tone, title] = kinds[kind]
  return (
    <View style={[styles.insight, { borderColor: line }]}>
      <Tile icon={icon} tone={tone} />
      <View style={styles.fill}>
        <Text kind="small">{possible && kind !== 'idea' ? 'Only a guess' : title}</Text>
        <Say selectable parts={text} />
        {(short ? [] : figures).map(({ name, value, shown, how, filter }) =>
          how ? (
            <Say key={name} kind="small" parts={[name + ': ', ...how, ' = ' + (value == null ? shown : fmt(value))]} />
          ) : (
            filter && (
              <TextButton key={name} onPress={() => panel({ view: 'rows', title: name, filter })}>
                {'See ' + name}
              </TextButton>
            )
          )
        )}
      </View>
    </View>
  )
}

/** What AI notices in a stretch of time. It comes by itself, and again after entries changed. */
export function Insights({ from, to }: { from: string; to: string }) {
  const { ask } = useApp()
  const assist = useConnected()
  const { state } = assist
  // The tab is there from the start, so it waits until somebody opens it.
  const focused = useIsFocused()
  const { items, waiting, problem, old, again } = useInsights(assist, { from, to }, state === 'on' && focused)
  let foot: ReactNode
  if (waiting) foot = <Waiting>AI is looking at your totals…</Waiting>
  else
    foot = (
      <>
        {!!problem && (
          <Text kind="sub" accessibilityLiveRegion="polite">
            {insightProblem(problem)}
          </Text>
        )}
        {!items && problem !== 'few' && (
          <Button tone="primary" icon="spark" onPress={again} style={styles.start}>
            {problem ? 'Try again' : 'Find insights'}
          </Button>
        )}
        {items && old && (
          <Links>
            <Note icon="clock">Your entries changed after this.</Note>
            <TextButton onPress={again}>Look again</TextButton>
          </Links>
        )}
        {items && !old && <Text kind="small">Written by AI. Every figure was worked out from your own entries.</Text>}
      </>
    )
  return (
    <Card>
      <CardHead title="AI insights">
        {state === 'on' && items && (
          <TextButton onPress={() => ask?.('What else stands out?', { from, to })}>Ask more</TextButton>
        )}
      </CardHead>
      <View style={{ gap: 12 }}>
        {state !== 'on' ? (
          <AIOffer>
            {state === 'offer'
              ? 'AI can look at the totals of this period and point out changes, habits and ways to save.'
              : 'AI could point out changes, habits and ways to save here, but this server cannot use it yet.'}
          </AIOffer>
        ) : (
          <>
            {items ? (
              items.map((item, i) => <Insight key={i} {...item} />)
            ) : (
              <Text kind="sub">Changes, habits and ways to save that are easy to miss in the charts.</Text>
            )}
            {foot}
          </>
        )}
      </View>
    </Card>
  )
}

/** The first of this month's insights, on Home. They are the same as in Reports, so this asks for nothing extra. */
export function Noticed() {
  const { today, navigate } = useApp()
  const assist = useConnected()
  const focused = useIsFocused()
  const { items, waiting } = useInsights(assist, { from: datePart(today) + '-01', to: today }, focused)
  if (!items && !waiting) return null
  return (
    <Card>
      <CardHead title="AI noticed">
        {items && <TextButton onPress={() => navigate('Reports')}>All insights</TextButton>}
      </CardHead>
      <View style={{ gap: 12 }}>
        {items ? (
          items.slice(0, 2).map((item, i) => <Insight key={i} {...item} short />)
        ) : (
          <Waiting>AI is looking at your month…</Waiting>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0, gap: 4 },
  start: { alignSelf: 'flex-start' },
  status: { justifyContent: 'center', minHeight: 44 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  offer: { gap: 10, padding: 16, borderRadius: 22 },
  insight: { flexDirection: 'row', gap: 14, paddingTop: 14, borderTopWidth: 1 },
})

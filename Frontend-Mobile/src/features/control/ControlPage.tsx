import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import { Backdrop } from '@/components/Backdrop'
import { Icon } from '@/components/Icon'
import { Columns, Page } from '@/components/Page'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { controlName } from '@/domain/control.js'
import { switchTitle } from '@/domain/several.js'
import { Circle } from '@/features/accounts/Circle'
import { several } from '@/state/account'
import { useApp } from '@/state/app'
import { useSeveral } from '@/state/useSeveral'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

type HeadProps = { title: string; text: string; panel: boolean }
/** Above every part of the super admin page. The circle leads to the other accounts. */
function ControlHead({ title, text, panel }: HeadProps) {
  const { hero } = useTheme()
  const { insets, gutter } = useLayout()
  const { navigate } = useApp()
  const { list, open } = useSeveral()
  const mine = list.find(({ id }) => id === open)
  return (
    <HeroColors>
      <View
        style={[
          styles.head,
          { backgroundColor: hero.solid },
          panel ? styles.panel : { paddingTop: insets.top + 14, paddingHorizontal: gutter + 12 },
        ]}
      >
        <Backdrop colours={hero.backdrop} />
        <View style={styles.top}>
          <View style={[styles.name, { backgroundColor: hero.chip }]}>
            <Icon name="shield" size={17} />
            <Text kind="label" color="ink">
              {controlName}
            </Text>
          </View>
          {mine && (
            <Press
              label={list.length > 1 ? switchTitle : 'Your account'}
              hitSlop={6}
              onPress={() => (list.length > 1 ? several.choose() : navigate('You'))}
            >
              <Circle item={mine} size={42} ground={hero.solid} />
            </Press>
          )}
        </View>
        <Text accessibilityRole="header" style={[display(34, -0.034, 1.12), styles.title]}>
          {title}
        </Text>
        <Text color="muted" accessibilityLiveRegion="polite">
          {text}
        </Text>
      </View>
    </HeroColors>
  )
}

type Parts = ComponentProps<typeof Columns>['parts']
/** One page: its coloured header, and cards that stand beside each other on a tablet. */
export function ControlPage({ title, text, parts }: Omit<HeadProps, 'panel'> & { parts: Parts }) {
  const { columns, insets } = useLayout()
  const panel = columns === 2
  const head = <ControlHead title={title} text={text} panel={panel} />
  return (
    <Page hero={panel ? undefined : head}>
      {panel && <View style={{ height: Math.max(0, 8 - insets.top) }} />}
      <View style={[styles.cards, !panel && { marginTop: 12 }]}>
        <Columns parts={[panel && { key: 'head', side: 'both', node: head }, ...parts]} />
      </View>
    </Page>
  )
}

const styles = StyleSheet.create({
  head: { overflow: 'hidden', paddingBottom: 26, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  panel: { paddingTop: 24, paddingHorizontal: 28, borderRadius: 36 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42 },
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 17,
  },
  title: { marginTop: 14, marginBottom: 2 },
  cards: { gap: 12 },
})

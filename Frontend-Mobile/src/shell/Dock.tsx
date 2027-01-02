import { begin } from '@/lib/probe'
import { usePathname } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated'
import { gradient } from '@/components/Backdrop'
import { IconButton } from '@/components/buttons'
import { Avatar } from '@/components/cards'
import { BrandMark, Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { controlName, controlPages } from '@/domain/control.js'
import { initials } from '@/domain/people.js'
import { showPage } from '@/lib/shown'
import { useApp, type View as Page } from '@/state/app'
import { spring } from '@/theme/motion'
import { createStyles, useColors, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { dockHeight, useLayout } from '@/theme/useLayout'

/** By the name of the file in src/app. */
type TabNames = Record<string, [title: Page, icon: string]>
const money: TabNames = {
  index: ['Home', 'home'],
  activity: ['Activity', 'activity'],
  plan: ['Plan', 'wallet'],
  reports: ['Reports', 'bars'],
}
const names = controlPages.map(([title, icon]) => [title === 'People' ? 'index' : title.toLowerCase(), [title, icon]])
const control: TabNames = Object.fromEntries(names)

type BarProps = BottomTabBarProps & { tabs: TabNames }
function useTabs({ state, emitter, navigateToTab, tabs }: BarProps) {
  return state.routes.map((route, index) => {
    const on = index === state.index
    const [title, icon] = tabs[route.name]
    return {
      key: route.key,
      ...{ title, icon, on },
      press() {
        // Pressing the open tab goes back to its first page, or to the top of it.
        begin('tab ' + route.name)
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
        if (on || event.defaultPrevented) return
        showPage(title)
        navigateToTab(route.key)
      },
    }
  })
}

function AddButton({ onActivity, size }: { onActivity: boolean; size: number }) {
  const { add, date } = useApp()
  const c = useColors()
  const styles = useStyles()
  const turn = useSharedValue(0)
  const shape = useAnimatedStyle(() => ({ transform: [{ rotate: turn.get() * 90 + 'deg' }] }))
  return (
    <Press
      label="Add an entry"
      haptic="tap"
      shrink={0.9}
      onPressIn={() => turn.set(withSpring(1, spring))}
      onPressOut={() => turn.set(withSpring(0, spring))}
      onPress={() => add(onActivity ? { date } : undefined)}
      style={[styles.add, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Animated.View style={shape}>
        <Icon name="plus" size={28} weight={2.2} color={c.onAction} />
      </Animated.View>
    </Press>
  )
}

/** Phones and tablets: the tabs, and the Add button beside them if there is one, floating over the page. */
function Dock({ add, ...props }: BarProps & { add?: ReactNode }) {
  const styles = useStyles()
  const c = useColors()
  const { width, insets, columns } = useLayout()
  // Bills is white down to the bottom edge, so a fade to the page colour would show.
  const plain = usePathname().endsWith('/bills') && columns === 1
  const list = useTabs(props)
  const active = props.state.index
  const bar = Math.min(width - 28, 390) - (add ? dockHeight + 8 : 0)
  const step = (bar - 10) / list.length
  const at = useDerivedValue(() => withSpring(active * step, spring), [active, step])
  const marker = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() }] }))
  const bottom = Math.max(insets.bottom, 14)
  return (
    <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: bottom }]}>
      {!plain && <View pointerEvents="none" style={styles.fade} />}
      <View style={styles.row}>
        <View style={[styles.links, { width: bar }]} accessibilityRole="tablist">
          <Animated.View style={[styles.marker, { width: step }, marker]} />
          {list.map(({ key, title, icon, on, press }) => (
            <Press
              key={key}
              label={title}
              accessibilityRole="tab"
              selected={on}
              haptic="select"
              shrink={0.94}
              onPress={press}
              style={styles.link}
            >
              <Icon name={icon} size={22} weight={on ? 2.1 : 1.75} color={on ? c.accentText : c.muted} />
              <Text
                kind="tiny"
                tight
                numberOfLines={1}
                style={{ color: on ? c.accentText : c.muted, fontFamily: on ? fonts.strong : fonts.medium }}
              >
                {title}
              </Text>
            </Press>
          ))}
        </View>
        {add}
      </View>
    </View>
  )
}

/** Large tablets: the same tabs down the side, with `top` above them and `end` at the bottom. */
function Rail({ top, end, ...props }: BarProps & { top: ReactNode; end: ReactNode }) {
  const styles = useStyles()
  const c = useColors()
  const { insets } = useLayout()
  const { scheme, setTheme } = useApp()
  const dark = scheme === 'dark'
  return (
    <View
      style={[
        styles.rail,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingLeft: insets.left },
      ]}
    >
      <View style={styles.railGroup}>
        {top}
        {useTabs(props).map(({ key, title, icon, on, press }) => (
          <Press
            key={key}
            label={title}
            accessibilityRole="tab"
            selected={on}
            haptic="select"
            onPress={press}
            style={[styles.railLink, on && { backgroundColor: c.navOn }]}
          >
            <Icon name={icon} size={22} weight={on ? 2.1 : 1.75} color={on ? c.accentText : c.muted} />
            <Text kind="small" style={{ color: on ? c.accentText : c.muted, fontFamily: fonts.medium }}>
              {title}
            </Text>
          </Press>
        ))}
      </View>
      <View style={styles.railGroup}>
        <IconButton
          icon={dark ? 'sun' : 'moon'}
          label={dark ? 'Use light theme' : 'Use dark theme'}
          color={c.muted}
          onPress={(at) => setTheme(dark ? 'light' : 'dark', at)}
        />
        {end}
      </View>
    </View>
  )
}

export function TabBar(props: BottomTabBarProps) {
  const { wide } = useLayout()
  const { navigate, accounts, prefs, changePrefs } = useApp()
  const { muted } = useColors()
  const onActivity = props.state.routes[props.state.index].name === 'activity'
  if (!wide) return <Dock {...props} tabs={money} add={<AddButton onActivity={onActivity} size={dockHeight} />} />
  return (
    <Rail
      {...props}
      tabs={money}
      top={
        <>
          <BrandMark />
          <AddButton onActivity={onActivity} size={64} />
        </>
      }
      end={
        <>
          <IconButton
            icon={prefs.hidden ? 'eyeOff' : 'eye'}
            label={prefs.hidden ? 'Show amounts' : 'Hide amounts'}
            color={muted}
            onPress={() => changePrefs({ hidden: !prefs.hidden })}
          />
          <Press label="Your profile" hitSlop={5} onPress={() => navigate('Profile')}>
            <Avatar name={initials(accounts.me.name).charAt(0)} size={34} />
          </Press>
        </>
      }
    />
  )
}

/** The same bar in the super admin page, where there is nothing to add and nothing to hide. */
export function ControlBar(props: BottomTabBarProps) {
  const { wide } = useLayout()
  const { open } = useApp()
  const { hero, colors } = useTheme()
  const styles = useStyles()
  if (!wide) return <Dock {...props} tabs={control} />
  return (
    <Rail
      {...props}
      tabs={control}
      top={
        <View style={[styles.mark, { backgroundColor: hero.solid }]} accessible accessibilityLabel={controlName}>
          <Icon name="shield" size={26} color={hero.ink} />
        </View>
      }
      end={<IconButton icon="signout" label="Sign out" color={colors.muted} onPress={() => open('signOut')} />}
    />
  )
}

const useStyles = createStyles((c) => ({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 40, paddingHorizontal: 14 },
  // The page fades out behind the bar.
  fade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: gradient(180, [
      [c.canvas + '00', 0],
      [c.canvas, 0.62],
    ]),
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  links: {
    flexDirection: 'row',
    height: dockHeight,
    padding: 5,
    borderRadius: dockHeight / 2,
    backgroundColor: c.dock,
    boxShadow: `inset 0 0 0 1px ${c.dockLine}, 0 16px 34px -14px #02143a66`,
  },
  marker: { position: 'absolute', top: 5, bottom: 5, left: 5, borderRadius: 28, backgroundColor: c.accentSoft },
  link: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.action,
    boxShadow: '0 16px 34px -14px #02143a80',
  },
  mark: { width: 56, height: 56, marginBottom: 8, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rail: { width: 104, alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.canvas },
  railGroup: { alignItems: 'center', gap: 10 },
  railLink: { width: 84, height: 66, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 3 },
}))

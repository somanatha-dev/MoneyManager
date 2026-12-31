import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Backdrop } from '@/components/Backdrop'
import { Button, TextButton } from '@/components/buttons'
import { Card, CardHead, RowItem, Standout, Strip, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Icon } from '@/components/Icon'
import { Columns, Page, PageHead } from '@/components/Page'
import { Text } from '@/components/Text'
import { rankCategories } from '@/domain/categories.js'
import { reminderCommand } from '@/domain/commands.js'
import { clock, effective, label, twelve } from '@/domain/model.js'
import { askShort, askTitle } from '@/domain/moving.js'
import { ordinal } from '@/domain/observe.js'
import { apartCommand, apartHow, apartNote, apartText, apartTitle } from '@/domain/control.js'
import { accessText, initials, isSuper, showMobile } from '@/domain/people.js'
import { build, fix, version } from '@/lib/version'
import { reportsPromise } from '@/domain/privacy.js'
import { useApp } from '@/state/app'
import { firstToTry } from '@/state/fixes'
import { useLock } from '@/state/lock'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { waysOf } from '@/features/lock/LockSheet'
import { ReportsCard } from './ErrorReports'
import { Faces, PersonRow, PrivacyNote } from './PersonRow'
import { ReportsSwitch } from './Privacy'
import { Ring } from './Ring'

/** How far the contact card reaches up into the coloured header on phones. */
const overlap = 98

function ProfileHero() {
  const { me } = useApp().accounts
  const { hero } = useTheme()
  const { insets, gutter, columns } = useLayout()
  const panel = columns === 2
  return (
    <HeroColors>
      <View
        style={[
          styles.hero,
          { backgroundColor: hero.solid },
          panel ? styles.heroPanel : { paddingTop: insets.top, paddingHorizontal: gutter, paddingBottom: overlap + 18 },
        ]}
      >
        <Backdrop colours={hero.backdrop} />
        <PageHead plain title="Profile" back="Home" />
        <View style={styles.identity}>
          <Ring size={panel ? 200 : 172}>{initials(me.name).charAt(0)}</Ring>
          <Text center accessibilityRole="header" style={[display(31, -0.035, 1.15), { marginTop: 6 }]}>
            {me.name}
          </Text>
          <View style={[styles.role, { backgroundColor: hero.chip }]}>
            <Icon name="shield" size={17} />
            <Text kind="label" color="ink">
              {me.role}
            </Text>
          </View>
        </View>
      </View>
    </HeroColors>
  )
}

function Detail({ icon, name, value, first }: { icon: string; name: string; value: string; first?: boolean }) {
  const { line } = useTheme().colors
  return (
    <View style={[styles.detail, !first && { borderTopWidth: 1, borderColor: line }]}>
      <Tile icon={icon} />
      <View style={styles.fill}>
        <Text kind="sub">{name}</Text>
        <Text kind="name">{value}</Text>
      </View>
    </View>
  )
}

function Payday() {
  const { db, month } = useApp()
  const { payday } = effective(db.rates, month)
  return <Detail icon="calendar" name="Payday" value={payday ? ordinal(payday) + ' of every month' : 'Not set'} />
}

/** Also in the control centre, which has no amounts to hide and no payday. */
export function Contact() {
  const { accounts, control, prefs, changePrefs, scheme, setTheme, open } = useApp()
  const { me } = accounts
  const dark = scheme === 'dark'
  return (
    <Standout
      ground="paper"
      cardStyle={{ paddingTop: 10 }}
      strip={
        <Strip
          tall
          label="Quick settings"
          buttons={[
            { title: 'Edit', icon: 'edit', onPress: () => open('me') },
            {
              key: 'theme',
              title: dark ? 'Light' : 'Dark',
              icon: dark ? 'sun' : 'moon',
              onPress: (at) => setTheme(dark ? 'light' : 'dark', at),
            },
            ...(control
              ? []
              : [
                  {
                    key: 'hide',
                    title: prefs.hidden ? 'Show ₹' : 'Hide ₹',
                    icon: prefs.hidden ? 'eyeOff' : 'eye',
                    on: prefs.hidden,
                    onPress: () => changePrefs({ hidden: !prefs.hidden }),
                  },
                ]),
            { title: 'Sign out', icon: 'signout', onPress: () => open('signOut') },
          ]}
        />
      }
    >
      <Detail first icon="mail" name={me.verified === false ? 'Email, not confirmed yet' : 'Email'} value={me.email} />
      <Detail icon="phone" name="Mobile number" value={showMobile(me.phone) || 'Not added'} />
      {!control && <Payday />}
    </Standout>
  )
}

/** Tablets list this many people here. The rest are on the People page. */
const listed = 5

function PeopleCard() {
  const { accounts, navigate, open } = useApp()
  const { columns } = useLayout()
  const people = accounts.people.filter((person) => !person.erasedOn)
  return (
    <Card>
      <CardHead title="People">
        <TextButton onPress={() => navigate('People')}>
          {people.length ? 'See all ' + people.length : 'Open'}
        </TextButton>
      </CardHead>
      {columns === 2 ? (
        <View style={{ gap: 10, marginBottom: 14 }}>
          <View>
            {people.slice(0, listed).map((person, i) => (
              <PersonRow key={person.id} person={person} first={!i} />
            ))}
          </View>
          <PrivacyNote />
        </View>
      ) : (
        <View style={styles.short}>
          <Faces people={people} />
          <Text kind="sub" style={styles.fill}>
            {accessText(people)}
          </Text>
        </View>
      )}
      <Button tone="primary" size="large" icon="userPlus" onPress={() => open('invite')}>
        Create account
      </Button>
    </Card>
  )
}

type SettingProps = {
  icon: string
  name: string
  text: string
  onPress: () => void
  first?: boolean
  children?: ReactNode
}

function Setting({ icon, name, text, onPress, first, children }: SettingProps) {
  return (
    <RowItem
      first={first}
      lead={<Tile icon={icon} />}
      title={name}
      text={text}
      onPress={onPress}
      arrow={!children}
      end={children}
    />
  )
}

const themes = [
  { value: '', title: 'Same as the phone' },
  { value: 'light', title: 'Light' },
  { value: 'dark', title: 'Dark' },
]

function AppLock({ first }: { first?: boolean }) {
  const { accounts, open } = useApp()
  const { mine } = useLock(accounts.me.id)
  return (
    <Setting
      first={first}
      icon="finger"
      name="App lock"
      text={mine ? waysOf(mine.finger) : 'Off'}
      onPress={() => open('lock')}
    >
      <Switch on={!!mine} label="App lock" change={() => open('lock', { off: !!mine })} />
    </Setting>
  )
}

function Appearance() {
  const { prefs, setTheme, open } = useApp()
  const theme = prefs.theme || ''
  return (
    <Setting
      icon="moon"
      name="Appearance"
      text={themes.find((item) => item.value === theme)!.title}
      onPress={() =>
        open('choice', {
          title: 'Appearance',
          value: theme,
          options: themes,
          choose: (value) => setTheme((value || undefined) as 'light' | 'dark' | undefined),
        })
      }
    />
  )
}

/** In the control centre. In the app with money both are among the rest of its setup. */
export function ThisPhone() {
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        This phone
      </Text>
      <AppLock first />
      <Appearance />
    </Card>
  )
}

function Setup() {
  const { db, open, save } = useApp()
  const categories = rankCategories(db)
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Your setup
      </Text>
      <Setting
        first
        icon="layers"
        name="Categories"
        text={`${categories.length}${categories[0]?.count ? ', and ' + categories[0].name + ' is used most' : ''}`}
        onPress={() => open('categories')}
      />
      <Setting
        icon="bell"
        name="Nightly review"
        text={db.enabled ? 'Every day at ' + twelve(db.reminder) : 'Off'}
        onPress={() => open('reminder')}
      >
        <Switch
          on={db.enabled}
          label="Nightly review"
          change={() => {
            const next = { ...db, enabled: !db.enabled }
            save(next, 'Nightly review is ' + (next.enabled ? 'on.' : 'off.'), reminderCommand(next))
          }}
        />
      </Setting>
      <AppLock />
      <Setting icon="sliders" name="Home page" text="Choose what it shows" onPress={() => open('custom')} />
      <Appearance />
      <Setting icon="bars" name="Export" text="A report as PDF or Excel" onPress={() => open('export')} />
      <Setting icon="download" name="Backup" text="Save, restore or start again" onPress={() => open('backup')} />
    </Card>
  )
}

/** Also in the control centre. Its account has no plan and no assistant, and can only be handed over. */
export function Account() {
  const { accounts, control, assist, open } = useApp()
  const { me } = accounts
  const { moving } = me
  const unconfirmed = me.verified === false
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Signing in
      </Text>
      {moving && (
        <Setting
          first
          icon="alert"
          name={askTitle({ ...me, moving })}
          text={askShort}
          onPress={() => open('newAddress')}
        />
      )}
      {unconfirmed && (
        <Setting
          first={!moving}
          icon="mail"
          name="Confirm your email"
          text="So that you can get back in"
          onPress={() => open('confirmEmail')}
        />
      )}
      <Setting
        first={!unconfirmed && !moving}
        icon="lock"
        name="Password"
        text="Change it any time"
        onPress={() => open('password')}
      />
      <Setting icon="laptop" name="Your devices" text="Where you are signed in" onPress={() => open('devices')} />
      {isSuper(accounts.me) && (
        <Setting
          icon="key"
          name="Recovery codes"
          text="To get in when no email comes"
          onPress={() => open('recoveryCodes')}
        />
      )}
      {!control && (
        <Setting icon="wallet" name="Starting plan" text="Salary, limit and cash" onPress={() => open('setup')} />
      )}
      {!control && assist?.settings && (
        <Setting icon="spark" name="Assistant" text="Chat, suggestions and privacy" onPress={assist.settings} />
      )}
      <Setting icon="alert" name="Send error reports" text={reportsPromise} onPress={() => open('privacy')}>
        <ReportsSwitch />
      </Setting>
      <Setting icon="shield" name="Your privacy" text="What is kept, and who sees it" onPress={() => open('privacy')} />
      {!control && (
        <Setting icon="trash" name="Delete my account" text="With everything in it" onPress={() => open('leave')} />
      )}
    </Card>
  )
}

/** When a fix was made, in India's time like everything else. */
function madeAt(date: Date) {
  const [day, time] = clock(date.getTime()).split('T')
  return `${label(day)}, ${twelve(time)}`
}

/** Which version is running. Whoever has a question about the app is asked for this first. */
export function ThisApp() {
  const { accounts, setToast } = useApp()
  const { on } = firstToTry
  const latest = fix && `, fixed ${fix.made ? madeAt(fix.made) : fix.id}`
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        This app
      </Text>
      <RowItem
        first
        lead={<Tile icon="phone" />}
        title={'Version ' + version}
        text={build ? `Build ${build}${latest ?? ''}` : 'Only for trying things out'}
      />
      {/* Whoever has it on already can also switch it off. The super admin may use this phone for their own money. */}
      {on !== null && (on || isSuper(accounts.me)) && (
        <RowItem
          lead={<Tile icon="download" />}
          title="Get fixes first"
          text="Before everybody else. The app starts again"
          end={
            <Switch
              on={on}
              label="Get fixes first"
              change={() =>
                void firstToTry.set(!on).catch(() => setToast({ message: 'Could not change that now.', problem: true }))
              }
            />
          }
        />
      )}
    </Card>
  )
}

/** For a super admin from before version 3, until they have made an account of its own for that. */
function Apart() {
  const { raised } = useTheme().colors
  return (
    <Card style={{ gap: 10 }}>
      <Text kind="heading" accessibilityRole="header">
        {apartTitle}
      </Text>
      <Text>{apartText}</Text>
      <Text>{apartHow}</Text>
      <View style={[styles.command, { backgroundColor: raised }]}>
        <Text selectable kind="small">
          {apartCommand}
        </Text>
      </View>
      <Text kind="sub">{apartNote}</Text>
    </Card>
  )
}

export function Profile() {
  const { accounts } = useApp()
  const { columns, insets } = useLayout()
  const panel = columns === 2
  return (
    <Page bare hero={panel ? undefined : <ProfileHero />}>
      {panel && <View style={{ height: Math.max(0, 8 - insets.top) }} />}
      <View style={!panel && { marginTop: -overlap - 12, gap: 12 }}>
        <Columns
          parts={[
            panel && { key: 'hero', node: <ProfileHero /> },
            { key: 'contact', node: <Contact /> },
            isSuper(accounts.me) && { key: 'apart', side: 'right', node: <Apart /> },
            isSuper(accounts.me) && { key: 'people', side: 'right', node: <PeopleCard /> },
            isSuper(accounts.me) && { key: 'reports', side: 'right', node: <ReportsCard /> },
            { key: 'setup', side: 'right', node: <Setup /> },
            { key: 'account', side: 'right', node: <Account /> },
            { key: 'app', side: 'right', node: <ThisApp /> },
          ]}
        />
      </View>
    </Page>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  hero: { overflow: 'hidden', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  heroPanel: { padding: 6, paddingBottom: 40, borderRadius: 36 },
  identity: { alignItems: 'center' },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 9,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 17,
  },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 63, paddingVertical: 9 },
  command: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  short: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10, marginBottom: 16 },
})

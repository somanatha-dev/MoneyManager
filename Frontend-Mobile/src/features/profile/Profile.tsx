import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Backdrop } from '@/components/Backdrop'
import { Button, TextButton } from '@/components/buttons'
import { Card, CardHead, RowItem, Standout, Strip, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Icon } from '@/components/Icon'
import { Columns, Page, PageHead } from '@/components/Page'
import { Text } from '@/components/Text'
import { reminderCommand } from '@/domain/commands.js'
import { rankCategories } from '@/domain/categories.js'
import { effective, twelve } from '@/domain/model.js'
import { initials } from '@/domain/people.js'
import { goPreview } from '@/lib/navigate'
import { useApp } from '@/state/app'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { Faces, PersonRow, PrivacyNote } from './PersonRow'
import { Ring } from './Ring'

const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')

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

function Contact() {
  const { accounts, db, month, prefs, changePrefs, scheme, setTheme, open } = useApp()
  const { me } = accounts
  const dark = scheme === 'dark'
  const { payday } = effective(db.rates, month)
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
            {
              key: 'hide',
              title: prefs.hidden ? 'Show ₹' : 'Hide ₹',
              icon: prefs.hidden ? 'eyeOff' : 'eye',
              on: prefs.hidden,
              onPress: () => changePrefs({ hidden: !prefs.hidden }),
            },
            { title: 'Sign out', icon: 'signout', onPress: () => open('signOut') },
          ]}
        />
      }
    >
      <Detail first icon="mail" name="Email" value={me.email} />
      <Detail icon="phone" name="Phone" value={me.phone || 'Not added'} />
      <Detail icon="calendar" name="Payday" value={payday ? ordinal(payday) + ' of every month' : 'Not set'} />
    </Standout>
  )
}

/** Tablets list this many people here. The rest are on the People page. */
const listed = 5

function PeopleCard() {
  const { accounts, navigate, open } = useApp()
  const { columns } = useLayout()
  const { people } = accounts
  const on = people.filter((person) => person.on).length
  const off = people.length - on
  return (
    <Card>
      <CardHead title="People">
        <TextButton onPress={() => navigate('People')}>{'See all ' + people.length}</TextButton>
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
            {on} can sign in{off ? `, ${off} ${off === 1 ? 'is' : 'are'} switched off` : ''}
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

function Setup() {
  const { db, prefs, setTheme, open, save } = useApp()
  const categories = rankCategories(db)
  const theme = prefs.theme || ''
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
      <Setting icon="sliders" name="Home page" text="Choose what it shows" onPress={() => open('custom')} />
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
      <Setting icon="download" name="Backup" text="Save or restore a file" onPress={() => open('backup')} />
    </Card>
  )
}

function Account() {
  const { demo, workspace, own, unsent, assist, begin, open, resetDemo, switchProfile } = useApp()
  const waiting = unsent === 1 ? '1 change is waiting to be sent' : unsent + ' changes are waiting to be sent'
  const [name, text, action, other] = demo
    ? ['Demo workspace', 'Sample data only', own ? 'Use mine' : 'Sign in', begin]
    : workspace === 'personal'
      ? ['Only on this phone', 'Not saved in an account', 'Sign in', () => switchProfile('account')]
      : ['Your account', unsent ? waiting : 'Everything is saved', 'See demo', () => switchProfile('demo')]
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Signing in
      </Text>
      <Setting first icon="lock" name="Password" text="Change it any time" onPress={() => open('password')} />
      {!assist && (
        <Setting icon="user" name={name} text={text} onPress={other}>
          <Button tone="soft" size="small" onPress={other}>
            {action}
          </Button>
        </Setting>
      )}
      {demo && !assist && (
        <Setting icon="repeat" name="Start the demo over" text="Puts the sample data back" onPress={resetDemo} />
      )}
      {!demo && (
        <Setting icon="wallet" name="Starting plan" text="Salary, limit and cash" onPress={() => open('setup')} />
      )}
      {!assist && (
        <Setting icon="spark" name="Assistant preview" text="Try it with sample data" onPress={() => goPreview()} />
      )}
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
            accounts.me.role === 'Admin' && { key: 'people', side: 'right', node: <PeopleCard /> },
            { key: 'setup', side: 'right', node: <Setup /> },
            { key: 'account', side: 'right', node: <Account /> },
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
  short: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10, marginBottom: 16 },
})

import { reminderCommand } from '../../domain/commands.js'
import { useApp } from '../../app/context.js'
import { CardHead, Standout, Strip } from '../../components/cards.jsx'
import { IconButton, Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { rankCategories } from '../../domain/categories.js'
import { effective, twelve } from '../../domain/model.js'
import { initials } from '../../domain/people.js'
import { Faces, PersonRow, PrivacyNote } from './PersonRow.jsx'
import { Ring } from './Ring.jsx'

const ordinal = (n) => {
  const ending = n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'
  return n + ending
}

function Hero() {
  const { accounts, navigate } = useApp()
  const { me } = accounts
  return (
    <section className="hero profile-hero">
      <header className="page-head">
        <span>
          <IconButton className="back dock-only" icon="left" label="Back to Home" onClick={() => navigate('Home')} />
          <h1 className="title">Profile</h1>
        </span>
      </header>
      <div className="identity">
        <Ring>{initials(me.name).charAt(0)}</Ring>
        <h2>{me.name}</h2>
        <span className="role">
          <Icon name="shield" size={17} />
          {me.role}
        </span>
      </div>
    </section>
  )
}

function Detail({ icon, name, value }) {
  return (
    <div className="row">
      <span className="tile">
        <Icon name={icon} />
      </span>
      <span className="row-text">
        <small>{name}</small>
        <strong>{value}</strong>
      </span>
    </div>
  )
}

function Contact() {
  const { accounts, db, month, prefs, changePrefs, toggleTheme, open } = useApp()
  const { me } = accounts
  const dark = prefs.theme === 'dark'
  const { payday } = effective(db.rates, month)
  return (
    <Standout
      ground="paper"
      className="profile-contact"
      strip={
        <Strip label="Quick settings" tall>
          <button type="button" onClick={() => open('me')}>
            <Icon name="edit" />
            Edit
          </button>
          <button type="button" onClick={toggleTheme}>
            <Icon name={dark ? 'sun' : 'moon'} />
            {dark ? 'Light' : 'Dark'}
          </button>
          <button type="button" aria-pressed={prefs.hidden} onClick={() => changePrefs({ hidden: !prefs.hidden })}>
            <Icon name={prefs.hidden ? 'eyeOff' : 'eye'} />
            {prefs.hidden ? 'Show ₹' : 'Hide ₹'}
          </button>
          <button type="button" onClick={() => accounts.setSignedOut(true)}>
            <Icon name="signout" />
            Sign out
          </button>
        </Strip>
      }
    >
      <Detail icon="mail" name="Email" value={me.email} />
      <Detail icon="phone" name="Phone" value={me.phone || 'Not added'} />
      <Detail icon="calendar" name="Payday" value={payday ? ordinal(payday) + ' of every month' : 'Not set'} />
    </Standout>
  )
}

// Larger screens list this many people here. The rest are on the People page.
const shown = 5

function PeopleCard() {
  const { accounts, navigate, open } = useApp()
  const { people } = accounts
  const on = people.filter((person) => person.on).length
  const off = people.length - on
  return (
    <section className="card profile-people">
      <CardHead title="People">
        <span className="sub rail-only people-count">
          {on} of {people.length} can sign in
        </span>
        <button
          type="button"
          className={people.length > shown ? 'text-button' : 'text-button dock-only'}
          onClick={() => navigate('People')}
        >
          See all {people.length}
        </button>
        <button type="button" className="btn primary small rail-only" onClick={() => open('invite')}>
          <Icon name="userPlus" size={19} />
          Create account
        </button>
      </CardHead>
      <div className="people-short dock-only">
        <Faces people={people} />
        <span className="sub">
          {on} can sign in{off ? `, ${off} ${off === 1 ? 'is' : 'are'} switched off` : ''}
        </span>
      </div>
      <div className="rail-only">
        {people.slice(0, shown).map((person) => (
          <PersonRow key={person.id} person={person} />
        ))}
        <PrivacyNote />
      </div>
      <button type="button" className="btn primary large full dock-only" onClick={() => open('invite')}>
        <Icon name="userPlus" />
        Create account
      </button>
    </section>
  )
}

function Setting({ icon, name, text, onClick, children }) {
  return (
    <div className="row">
      <button type="button" className="row-main" onClick={onClick}>
        <span className="tile">
          <Icon name={icon} />
        </span>
        <span className="row-text">
          <strong>{name}</strong>
          <small>{text}</small>
        </span>
        {!children && <Icon name="right" size={19} />}
      </button>
      {children}
    </div>
  )
}

function Setup() {
  const { db, open, save } = useApp()
  const categories = rankCategories(db)
  return (
    <section className="card">
      <h2 className="heading">Your setup</h2>
      <Setting
        icon="layers"
        name="Categories"
        text={`${categories.length}${categories[0]?.count ? ', and ' + categories[0].name + ' is used most' : ''}`}
        onClick={() => open('categories')}
      />
      <Setting
        icon="bell"
        name="Nightly review"
        text={db.enabled ? 'Every day at ' + twelve(db.reminder) : 'Off'}
        onClick={() => open('reminder')}
      >
        <Switch
          on={db.enabled}
          label="Nightly review"
          change={() =>
            save({ ...db, enabled: !db.enabled }, 'Nightly review is ' + (db.enabled ? 'off.' : 'on.'),
              reminderCommand({ ...db, enabled: !db.enabled }))
          }
        />
      </Setting>
      <Setting icon="sliders" name="Home page" text="Choose what it shows" onClick={() => open('custom')} />
      <Setting icon="download" name="Backup" text="Save or restore a file" onClick={() => open('backup')} />
    </section>
  )
}

function Account() {
  const { online, demo, assist, begin, open, resetDemo, switchProfile } = useApp()
  return (
    <section className="card">
      <h2 className="heading">Signing in</h2>
      <Setting icon="lock" name="Password" text="Change it any time" onClick={() => open('password')} />
      {!assist && (
        <Setting
          icon="user"
          name={demo ? 'Demo workspace' : 'Your workspace'}
          text={demo ? 'Sample data only' : online ? 'Private account' : 'Saved on this device'}
          onClick={demo ? begin : () => switchProfile('demo')}
        >
          <button type="button" className="btn soft small" onClick={demo ? begin : () => switchProfile('demo')}>
            {demo ? 'Use mine' : 'See demo'}
          </button>
        </Setting>
      )}
      {demo && resetDemo && (
        <Setting icon="repeat" name="Start the demo over" text="Puts the sample data back" onClick={resetDemo} />
      )}
      {!demo && <Setting icon="wallet" name="Starting plan" text="Salary, limit and cash" onClick={() => open('setup')} />}
      {!assist && (
        <Setting
          icon="spark"
          name="Assistant preview"
          text="Try it with sample data"
          onClick={() => location.assign('#Preview/Home')}
        />
      )}
    </section>
  )
}

export function Profile() {
  const { accounts } = useApp()
  return (
    <>
      <div className="page-column">
        <Hero />
        <Contact />
      </div>
      <div className="page-column profile-cards">
        {accounts.me.role === 'Admin' && <PeopleCard />}
        <Setup />
        <Account />
      </div>
    </>
  )
}

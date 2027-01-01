import { useApp } from '../../app/context.js'
import { CardHead, Standout, Strip } from '../../components/cards.jsx'
import { IconButton, Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { rankCategories } from '../../domain/categories.js'
import { reminderCommand } from '../../domain/commands.js'
import { effective, twelve } from '../../domain/model.js'
import { askShort, askTitle } from '../../domain/moving.js'
import { ordinal } from '../../domain/observe.js'
import { apartCommand, apartHow, apartNote, apartText, apartTitle } from '../../domain/control.js'
import { accessText, initials, isSuper, showMobile } from '../../domain/people.js'
import { reportsPromise } from '../../domain/privacy.js'
import { ReportsCard } from './ErrorReports.jsx'
import { Faces, PersonRow, PrivacyNote } from './PersonRow.jsx'
import { Ring } from './Ring.jsx'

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

function Payday() {
  const { db, month } = useApp()
  const { payday } = effective(db.rates, month)
  return <Detail icon="calendar" name="Payday" value={payday ? ordinal(payday) + ' of every month' : 'Not set'} />
}

/** Also in the control centre, which has no amounts to hide and no payday. */
export function Contact() {
  const { accounts, control, prefs, changePrefs, toggleTheme, open } = useApp()
  const { me } = accounts
  const dark = prefs.theme === 'dark'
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
          {!control && (
            <button type="button" aria-pressed={prefs.hidden} onClick={() => changePrefs({ hidden: !prefs.hidden })}>
              <Icon name={prefs.hidden ? 'eyeOff' : 'eye'} />
              {prefs.hidden ? 'Show ₹' : 'Hide ₹'}
            </button>
          )}
          <button type="button" onClick={accounts.signOut}>
            <Icon name="signout" />
            Sign out
          </button>
        </Strip>
      }
    >
      <Detail icon="mail" name={me.verified ? 'Email' : 'Email, not confirmed yet'} value={me.email} />
      <Detail icon="phone" name="Mobile number" value={showMobile(me.phone) || 'Not added'} />
      {!control && <Payday />}
    </Standout>
  )
}

// Larger screens list this many people here. The rest are on the People page.
const shown = 5

function PeopleCard() {
  const { accounts, navigate, open } = useApp()
  const people = accounts.people.filter((person) => !person.erasedOn)
  return (
    <section className="card profile-people">
      <CardHead title="People">
        <span className="sub rail-only people-count">{accessText(people)}</span>
        <button type="button" className="text-button" onClick={() => navigate('People')}>
          {people.length ? 'See all ' + people.length : 'Open'}
        </button>
        <button type="button" className="btn primary small rail-only" onClick={() => open('invite')}>
          <Icon name="userPlus" size={19} />
          Create account
        </button>
      </CardHead>
      <div className="people-short dock-only">
        <Faces people={people} />
        <span className="sub">{accessText(people)}</span>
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
            save(
              { ...db, enabled: !db.enabled },
              'Nightly review is ' + (db.enabled ? 'off.' : 'on.'),
              reminderCommand({ ...db, enabled: !db.enabled })
            )
          }
        />
      </Setting>
      <Setting icon="sliders" name="Home page" text="Choose what it shows" onClick={() => open('custom')} />
      <Setting icon="bars" name="Export" text="A report as PDF or Excel" onClick={() => open('export')} />
      <Setting icon="download" name="Backup" text="Save, restore or start again" onClick={() => open('backup')} />
    </section>
  )
}

/** Also in the control centre. Its account has no plan and no assistant, and can only be handed over. */
export function Account() {
  const { accounts, control, assist, open, prefs, changePrefs } = useApp()
  const isSent = prefs.reports !== false
  return (
    <section className="card">
      <h2 className="heading">Signing in</h2>
      {accounts.me.moving && (
        <Setting icon="alert" name={askTitle(accounts.me)} text={askShort} onClick={() => open('newAddress')} />
      )}
      {!accounts.me.verified && (
        <Setting
          icon="mail"
          name="Confirm your email"
          text="So that you can get back in"
          onClick={() => open('confirmEmail')}
        />
      )}
      <Setting icon="lock" name="Password" text="Change it any time" onClick={() => open('password')} />
      <Setting icon="laptop" name="Your devices" text="Where you are signed in" onClick={() => open('devices')} />
      {isSuper(accounts.me) && (
        <Setting
          icon="key"
          name="Recovery codes"
          text="To get in when no email comes"
          onClick={() => open('recoveryCodes')}
        />
      )}
      {!control && (
        <>
          <Setting icon="wallet" name="Starting plan" text="Salary, limit and cash" onClick={() => open('setup')} />
          <Setting
            icon="spark"
            name="Assistant"
            text="Chat, suggestions and privacy"
            onClick={() => assist.panel('settings')}
          />
        </>
      )}
      <Setting icon="alert" name="Send error reports" text={reportsPromise} onClick={() => open('privacy')}>
        <Switch on={isSent} label="Send error reports" change={() => changePrefs({ reports: !isSent })} />
      </Setting>
      <Setting icon="shield" name="Your privacy" text="What is kept, and who sees it" onClick={() => open('privacy')} />
      {!control && (
        <Setting icon="trash" name="Delete my account" text="With everything in it" onClick={() => open('leave')} />
      )}
    </section>
  )
}

/** For a super admin from before version 3, until they have made an account of its own for that. */
function Apart() {
  return (
    <section className="card apart">
      <h2 className="heading">{apartTitle}</h2>
      <p>{apartText}</p>
      <p>{apartHow}</p>
      <code>{apartCommand}</code>
      <p className="sub">{apartNote}</p>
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
        {isSuper(accounts.me) && (
          <>
            <Apart />
            <PeopleCard />
            <ReportsCard />
          </>
        )}
        <Setup />
        <Account />
      </div>
    </>
  )
}

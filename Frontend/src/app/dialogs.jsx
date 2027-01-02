import { useApp } from './context.js'
import { Dialog } from '../components/Dialog.jsx'
import { label, levels } from '../domain/model.js'
import { historyName } from '../domain/privacy.js'
import { SeparateForm } from '../features/accounts/Accounts.jsx'
import { StopForm } from '../features/control/StopForm.jsx'
import { PersonRules } from '../features/control/PersonRules.jsx'
import { Review } from '../features/activity/Review.jsx'
import { Search } from '../features/activity/Search.jsx'
import { BillDialog } from '../features/bills/BillDialog.jsx'
import { Categories, CategoryForm } from '../features/entry/CategoryList.jsx'
import { Entry } from '../features/entry/Entry.jsx'
import { Loan } from '../features/plan/Loan.jsx'
import { PlanForm } from '../features/plan/PlanForm.jsx'
import { CreateAccount } from '../features/profile/CreateAccount.jsx'
import { Devices } from '../features/profile/Devices.jsx'
import { RecoveryCodes } from '../features/profile/RecoveryCodes.jsx'
import { ErrorReport, ErrorReports } from '../features/profile/ErrorReports.jsx'
import { History } from '../features/profile/History.jsx'
import { Leave } from '../features/profile/Leave.jsx'
import { ConfirmEmail, ConfirmMe, EditMe, PasswordForm } from '../features/profile/me.jsx'
import { NewAddress } from '../features/profile/NewAddress.jsx'
import { PersonDetails, PersonPassword, RemovePerson } from '../features/profile/personForms.jsx'
import { PersonSheet } from '../features/profile/PersonSheet.jsx'
import { Privacy } from '../features/profile/Privacy.jsx'
import {
  AllowanceDetail,
  CashDetail,
  DayList,
  DebtDetail,
  EntryList,
  PriorityDetail,
} from '../features/reports/details.jsx'
import { Backup } from '../features/settings/Backup.jsx'
import { Export } from '../features/settings/Export.jsx'
import { HomeLayout } from '../features/settings/HomeLayout.jsx'
import { MonthPicker } from '../features/settings/MonthPicker.jsx'
import { Reminder } from '../features/settings/Reminder.jsx'
import { Start } from '../features/settings/Start.jsx'

// Asked before a form that would show an amount while amounts are hidden.
function ShowAmounts({ modal }) {
  const { reveal, close } = useApp()
  return (
    <div className="form">
      <p>This needs your amounts on screen.</p>
      <div className="buttons">
        <button type="button" className="btn primary" onClick={() => reveal(modal.next)}>
          Show amounts
        </button>
        <button type="button" className="btn" onClick={() => close()}>
          Keep hidden
        </button>
      </div>
    </div>
  )
}

// These draw the whole sheet themselves.
const sheets = {
  entry: Entry,
  review: Review,
  invite: CreateAccount,
  person: PersonSheet,
  addBill: BillDialog,
  bill: BillDialog,
  editBill: BillDialog,
  payment: BillDialog,
  resume: BillDialog,
}

// These fill a standard sheet: title, content, and whether it needs more width.
const contents = {
  backup: ['Backup', Backup],
  begin: ['Start with your numbers', Start],
  breakdown: [breakdownTitle, EntryList, true],
  budget: ['Your limit', PlanForm],
  budgetDetail: [allowanceTitle, AllowanceDetail],
  cash: ['How your cash adds up', CashDetail],
  categories: ['Categories', Categories],
  confirm: ['Confirm it’s you', ConfirmMe],
  confirmEmail: ['Confirm your email', ConfirmEmail],
  category: [(app, modal) => (modal.id ? 'Edit category' : 'New category'), CategoryForm],
  custom: ['Your Home page', HomeLayout],
  dayList: ['Every day', DayList, true],
  debt: ['What you owe', DebtDetail],
  devices: ['Your devices', Devices],
  export: ['Export', Export],
  history: [(app, modal) => (modal.mine ? historyName : 'Changes'), History],
  leave: ['Delete my account', Leave],
  list: [(app, modal) => modal.title || 'Entries', EntryList, true],
  loan: [loanTitle, Loan],
  me: ['Your details', EditMe],
  month: ['Choose a month', MonthPicker],
  newAddress: ['Your email address', NewAddress],
  opening: ['Starting cash', PlanForm],
  password: ['Password', PasswordForm],
  personDetails: ['Details', PersonDetails],
  personPassword: [passwordTitle, PersonPassword],
  personRules: ['Limits and switches', PersonRules],
  stopPerson: ['Suspend or lock', StopForm],
  priority: [(app, modal) => levels[modal.level], PriorityDetail, true],
  privacy: ['Your privacy', Privacy],
  recoveryCodes: ['Recovery codes', RecoveryCodes],
  reminder: ['Nightly review', Reminder],
  removePerson: [removeTitle, RemovePerson],
  report: ['What broke', ErrorReport],
  reports: ['Error reports', ErrorReports],
  reveal: ['Amounts are hidden', ShowAmounts],
  salary: ['Your salary', PlanForm],
  search: ['Search', Search, true],
  separate: ['Your own account', SeparateForm],
  setup: ['Your starting plan', PlanForm],
}

function breakdownTitle({ db }, { cat, level }) {
  const name = db.cats.find((item) => item.id === cat)?.name || 'Entries'
  return level === '' || level == null ? name : `${name}, ${levels[level].toLowerCase()}`
}
function passwordTitle({ accounts }, { id }) {
  const person = accounts.people.find((item) => item.id === id)
  return person && !person.invited ? 'Forgotten password' : 'New password'
}
function removeTitle({ accounts }, { id }) {
  const person = accounts.people.find((item) => item.id === id)
  return person?.erasedOn ? 'Erase for good?' : 'Delete account?'
}
function loanTitle({ db }, { id }) {
  return db.rows.find((row) => row.id === id)?.note || 'Loan'
}
function allowanceTitle({ data, month }) {
  return data.budget == null ? 'No limit yet' : 'How ' + label(month, { month: 'long' }) + ' adds up'
}

function OpenDialog({ modal, index }) {
  const app = useApp()
  const back = index > 0
  if (modal.kind === 'assist') return app.assist.dialog(modal, index)
  const Sheet = sheets[modal.kind]
  if (Sheet) return <Sheet modal={modal} back={back} />
  const [title, Content, wide = false] = contents[modal.kind]
  return (
    <Dialog title={typeof title === 'function' ? title(app, modal) : title} wide={wide} back={back}>
      <Content modal={modal} />
    </Dialog>
  )
}

export function Dialogs({ stack }) {
  return stack.map((modal, index) => <OpenDialog key={index + modal.kind} modal={modal} index={index} />)
}

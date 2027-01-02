import type { ReactNode } from 'react'
import { ChoiceSheet } from '@/components/pickers/ChoiceSheet'
import { DateSheet } from '@/components/pickers/DateSheet'
import { MonthSheet } from '@/components/pickers/MonthSheet'
import { TimeSheet } from '@/components/pickers/TimeSheet'
import { SeparateSheet } from '@/features/accounts/SeparateSheet'
import { Filters } from '@/features/activity/Filters'
import { Review } from '@/features/activity/Review'
import { Search } from '@/features/activity/Search'
import { AddBill } from '@/features/bills/AddBill'
import { BillSheet } from '@/features/bills/BillSheet'
import { Categories, CategoryForm } from '@/features/entry/Categories'
import { CategorySheet } from '@/features/entry/CategorySheet'
import { Entry } from '@/features/entry/Entry'
import { PersonRules } from '@/features/control/PersonRules'
import { StopForm } from '@/features/control/StopForm'
import { LockSheet } from '@/features/lock/LockSheet'
import { Loan } from '@/features/plan/Borrowing'
import { PlanForm } from '@/features/plan/PlanForm'
import { ConfirmEmail } from '@/features/profile/ConfirmEmail'
import { ConfirmMe } from '@/features/profile/ConfirmMe'
import { CreateAccount } from '@/features/profile/CreateAccount'
import { Devices } from '@/features/profile/Devices'
import { EditMe } from '@/features/profile/EditMe'
import { ErrorReport, ErrorReports } from '@/features/profile/ErrorReports'
import { History } from '@/features/profile/History'
import { Leave } from '@/features/profile/Leave'
import { NewAddress } from '@/features/profile/NewAddress'
import { PasswordForm } from '@/features/profile/PasswordForm'
import { PersonDetails } from '@/features/profile/PersonDetails'
import { PersonPassword } from '@/features/profile/PersonPassword'
import { PersonSheet } from '@/features/profile/PersonSheet'
import { Privacy } from '@/features/profile/Privacy'
import { RecoveryCodes } from '@/features/profile/RecoveryCodes'
import { RemovePerson } from '@/features/profile/RemovePerson'
import { SignOut } from '@/features/profile/SignOut'
import { AllowanceDetail, CashDetail, DayList, DebtDetail, EntryList, PriorityDetail } from '@/features/reports/details'
import { Backup } from '@/features/settings/Backup'
import { Export } from '@/features/settings/Export'
import { HomeLayout } from '@/features/settings/HomeLayout'
import { Reminder } from '@/features/settings/Reminder'
import { ShowAmounts } from '@/features/settings/ShowAmounts'
import { Start } from '@/features/settings/Start'
import type { AppState } from '@/state/app'
import type { AnySheet, SheetKind, SheetOf } from '@/state/sheets'

/** What each kind of sheet shows. */
const sheets: { [K in SheetKind]: (sheet: SheetOf<K>, app: AppState) => ReactNode } = {
  addBill: (options) => <AddBill {...options} />,
  assist: (sheet, { assist }) => assist?.sheet(sheet),
  backup: () => <Backup />,
  begin: () => <Start />,
  bill: (sheet) => <BillSheet sheet={sheet} />,
  breakdown: ({ kind, ...options }) => <EntryList {...options} />,
  budget: (options) => <PlanForm {...options} />,
  budgetDetail: () => <AllowanceDetail />,
  cash: (options) => <CashDetail {...options} />,
  categories: () => <Categories />,
  category: (options) => <CategoryForm {...options} />,
  chooseCategory: (options) => <CategorySheet {...options} />,
  choice: (options) => <ChoiceSheet {...options} />,
  confirm: (options) => <ConfirmMe {...options} />,
  confirmEmail: () => <ConfirmEmail />,
  custom: () => <HomeLayout />,
  date: (options) => <DateSheet {...options} />,
  dayList: (options) => <DayList {...options} />,
  debt: () => <DebtDetail />,
  devices: () => <Devices />,
  editBill: (sheet) => <BillSheet sheet={sheet} />,
  entry: (options) => <Entry {...options} />,
  export: () => <Export />,
  filters: () => <Filters />,
  history: (options) => <History {...options} />,
  invite: () => <CreateAccount />,
  leave: () => <Leave />,
  list: ({ kind, ...options }) => <EntryList {...options} />,
  loan: (options) => <Loan {...options} />,
  lock: (options) => <LockSheet {...options} />,
  me: () => <EditMe />,
  month: (options) => <MonthSheet {...options} />,
  newAddress: () => <NewAddress />,
  opening: (options) => <PlanForm {...options} />,
  password: () => <PasswordForm />,
  payment: (sheet) => <BillSheet sheet={sheet} />,
  person: (options) => <PersonSheet {...options} />,
  personDetails: (options) => <PersonDetails {...options} />,
  personPassword: (options) => <PersonPassword {...options} />,
  personRules: (options) => <PersonRules {...options} />,
  priority: (options) => <PriorityDetail {...options} />,
  privacy: () => <Privacy />,
  recoveryCodes: () => <RecoveryCodes />,
  reminder: () => <Reminder />,
  removePerson: (options) => <RemovePerson {...options} />,
  report: ({ id }) => <ErrorReport id={id} />,
  reports: () => <ErrorReports />,
  resume: (sheet) => <BillSheet sheet={sheet} />,
  reveal: (options) => <ShowAmounts {...options} />,
  review: (options) => <Review {...options} />,
  salary: (options) => <PlanForm {...options} />,
  search: () => <Search />,
  setup: (options) => <PlanForm {...options} />,
  separate: () => <SeparateSheet />,
  signOut: () => <SignOut />,
  stopPerson: (options) => <StopForm {...options} />,
  time: (options) => <TimeSheet {...options} />,
}

export function renderSheet(sheet: AnySheet, app: AppState) {
  const show = sheets[sheet.kind] as (sheet: AnySheet, app: AppState) => ReactNode
  return show(sheet, app)
}

import { useApp } from './context.js'
import { Dialog } from '../components/Dialog.jsx'
import { Pair } from '../components/controls.jsx'
import { FormError } from '../components/fields.jsx'
import { datePart, earlier, label, lastDay, levels, monthName, outstanding } from '../domain/model.js'
import { Review } from '../features/activity/Review.jsx'
import { Search } from '../features/activity/Search.jsx'
import { BillDialog } from '../features/bills/BillDialog.jsx'
import { Entry } from '../features/entry/Entry.jsx'
import { Categories, CategoryForm, PickCategory } from '../features/entry/categories.jsx'
import { PaceDetail } from '../features/home/SpendingPace.jsx'
import { Loan } from '../features/plan/Loan.jsx'
import { PlanForm } from '../features/plan/PlanForm.jsx'
import { BudgetDetail, CashDetail, Details } from '../features/reports/details.jsx'
import { Start } from '../features/workspace/Start.jsx'
import { Customise, MonthPicker, Reminder, Workspace } from '../features/workspace/settings.jsx'

const titles = {
  workspace: 'Your workspaces',
  setup: 'Start your personal plan',
  month: 'Choose a month',
  custom: 'Customise Home',
  search: 'Search entries',
  pick: 'Find a category',
  categories: 'Manage categories',
  category: 'Category',
  budgetDetail: 'How your budget adds up',
  cash: 'How your cash adds up',
  salary: 'Salary schedule',
  budget: 'Expense budget',
  opening: 'Opening cash',
  loan: 'Loan details',
  reminder: 'Nightly review',
  review: 'Review entries',
  dayList: 'Daily expenses',
  paceText: 'Daily spending data',
  reveal: 'Show amounts to continue',
}

export function Popup({ modal, back }) {
  const { db, data, month, today, close, reveal, error, open, fmt } = useApp()
  if (modal.kind === 'paceDetail') return <PaceDetail back={back} />
  if (modal.kind === 'begin') return <Start back={back} />
  if (['payment', 'invoice', 'bill', 'editBill', 'addBill'].includes(modal.kind))
    return <BillDialog modal={modal} back={back} />
  if (modal.kind === 'debt')
    return (
      <Dialog title="Still owed" back={back}>
        <div className="form">
          <p>Borrowing less principal repaid through {label(earlier(today, lastDay(month)))}.</p>
          {db.rows
            .filter((r) => r.type === 'borrow' && datePart(r.date) <= month)
            .map((r) => (
              <Pair
                key={r.id}
                name={r.note}
                value={fmt(
                  outstanding({ ...db, rows: db.rows.filter((t) => datePart(t.date) <= month) }, r)
                )}
                onClick={() => open('loan', { id: r.id })}
              />
            ))}
          <Pair name="Outstanding" value={fmt(data.debt)} />
          <button className="btn secondary" onClick={() => open('entry', { type: 'borrow' })}>
            Record loan
          </button>
        </div>
      </Dialog>
    )
  if (modal.kind === 'entry') return <Entry modal={modal} back={back} />
  const category = db.cats.find((cat) => cat.id === modal.cat)
  let title = modal.title || titles[modal.kind]
  if (modal.kind === 'priority') title = levels[modal.level]
  if (modal.kind === 'breakdown')
    title = category?.name + (modal.level === '' ? '' : ' · ' + levels[modal.level])
  if (modal.kind === 'review')
    title = modal.date === today ? 'Review today' : 'Review ' + label(modal.date || today)
  if (modal.kind === 'category') title = modal.id ? 'Edit category' : 'New category'
  const wide = ['search', 'list', 'breakdown', 'categories', 'dayList', 'paceText'].includes(modal.kind)
  let content
  switch (modal.kind) {
    case 'workspace':
      content = <Workspace />
      break
    case 'month':
      content = <MonthPicker />
      break
    case 'custom':
      content = <Customise />
      break
    case 'search':
      content = <Search />
      break
    case 'pick':
      content = <PickCategory select={modal.select} />
      break
    case 'categories':
      content = <Categories />
      break
    case 'category':
      content = (
        <CategoryForm
          item={db.cats.find((cat) => cat.id === modal.id)}
          select={modal.select}
          parentPick={modal.parentPick}
        />
      )
      break
    case 'salary':
    case 'budget':
    case 'setup':
    case 'opening':
      content = <PlanForm kind={modal.kind} />
      break
    case 'reminder':
      content = <Reminder />
      break
    case 'review':
      content = <Review modal={modal} />
      break
    case 'budgetDetail':
      content = <BudgetDetail />
      break
    case 'loan':
      content = <Loan id={modal.id} />
      break
    case 'cash':
      content = (
        <div className="form">
          <p>
            {monthName(month)} · Through {label(earlier(today, lastDay(month)))}
          </p>
          <p>Cash balance includes money received and borrowed, less money that left.</p>
          <CashDetail data={data} />
          <button className="btn secondary" type="button" onClick={() => open('opening')}>
            Edit opening cash
          </button>
        </div>
      )
      break
    case 'reveal':
      content = (
        <div className="form">
          <p>Amounts are hidden. Show them to open this form.</p>
          <div className="buttons">
            <button className="btn primary" type="button" onClick={() => reveal(modal.next)}>
              Show amounts
            </button>
            <button className="btn secondary" type="button" onClick={() => close()}>
              Cancel
            </button>
          </div>
        </div>
      )
      break
    default:
      content = <Details modal={modal} />
  }
  return (
    <Dialog title={title || 'Entries'} back={back} wide={wide}>
      {content}
      {error && ['workspace', 'categories'].includes(modal.kind) && <FormError>{error}</FormError>}
    </Dialog>
  )
}

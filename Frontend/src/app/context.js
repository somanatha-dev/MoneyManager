import { createContext, useContext } from 'react'

export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

export const homeDefaults = { chart: 'Pace', dayFirst: false, showDay: true, showInsights: true }
export const initialFilters = {
  view: 'Calendar',
  q: '',
  bill: '',
  type: '',
  cat: '',
  level: '',
  from: '',
  to: '',
}
export const chartModes = ['Pace', 'Money flow', 'Priority']
export const flowTypes = ['salary', 'income', 'borrow', 'expense', 'invest', 'repay']
export const flowLabels = {
  salary: 'Salary received',
  income: 'Other income',
  borrow: 'Borrowed',
  expense: 'Expenses',
  invest: 'Invested',
  repay: 'Repaid',
}

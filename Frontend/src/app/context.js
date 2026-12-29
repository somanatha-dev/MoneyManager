import { createContext, useContext } from 'react'

/** The ledger and what can be done with it. It stays the same while someone only moves between pages. */
export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

/** The chat that is open. It changes with every key, so the pages do not follow it. */
export const ChatContext = createContext(null)
export const useChat = () => useContext(ChatContext)

// Closes the sheet a control sits in, after its exit has played.
export const DismissContext = createContext(null)

const pages = ['Home', 'Activity', 'Plan', 'Reports', 'Bills', 'Profile', 'People']
/** What the Home page shows until the account says otherwise. */
export const homeDefaults = { chart: 'Pace', dayFirst: false, showDay: true, showInsights: true }
export const chartModes = ['Pace', 'Money flow', 'Priority']
export { initialFilters } from '../domain/filters.js'

export const pageFrom = (name) => pages.find((page) => page === name) || 'Home'

import { createContext, useContext } from 'react'

export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

// Closes the sheet a control sits in, after its exit has played.
export const DismissContext = createContext(null)

const pages = ['Home', 'Activity', 'Plan', 'Reports', 'Bills', 'Profile', 'People']
export const homeDefaults = { chart: 'Pace', dayFirst: false, showDay: true, showInsights: true }
export const chartModes = ['Pace', 'Money flow', 'Priority']
export const initialFilters = { q: '', bill: '', type: '', cat: '', level: '', from: '', to: '' }

export const pageFrom = (name) => pages.find((page) => page === name) || 'Home'

import type { Person } from '@/types'
import type { Account } from './account.js'
import type { Tone } from './control.js'
import type { PartId } from './counted.js'
import type { Space } from './reports.js'

type Meter = { used: number; most: number }
/** What the server adds up. There are totals in it, and nobody's name except of somebody who asks for a review. */
export type OverviewData = {
  /** The first day that was counted. */
  since: string | null
  people: { all: number; today: number; week: number; month: number; yes: number }
  days: { day: string; active: number; broke: number; refused: number; braked: number; failed: number }[]
  weeks: { from: string; active: number }[]
  /** Null for some, but fewer than five. Nothing at all while fewer than five said yes. */
  parts: Record<PartId, number | null> | null
  limits: {
    answers: Meter & { reached: number }
    help: Meter & { reached: number }
    reports: { reached: number }
  }
  emails: Meter
  space?: Space
  speed: Record<string, number>
  look: { id: string; count?: number; person?: string; name?: string }[]
}

/** Two sides of the same chart. `none` says why there is no number for a day. */
export type Chart = {
  points: { key: string; name: string; amount: number | null; none?: string }[]
  axis: [index: number, text: string][]
}
export const speeds: { id: string; most: number }[]
export const speedOf: (ms: number) => string
export const daysShown: number
export const weeksShown: number
export const manyRefused: number
export const peopleText: (n: number) => string
export const lookRows: (data: Pick<OverviewData, 'look'>) => {
  id: string
  icon: string
  title: string
  text: string
  /** Where something can be done about it: on a page, or with one person. */
  page?: 'Health' | 'Controls'
  person?: string
}[]
export function overviewTitle(data: OverviewData | null): string
export const chartNames: string[]
export function peopleChart(data: Pick<OverviewData, 'days' | 'weeks'>, today: string, byWeek: boolean): Chart
export const peopleFacts: (data: Pick<OverviewData, 'people'>) => [string, number][]
export const sinceText: (data: Pick<OverviewData, 'since'>, today: string) => string
export const partRows: (data: Pick<OverviewData, 'parts' | 'people'>) => {
  id: PartId
  name: string
  icon: string
  count: number | null
  text: string
  share: number
}[]
export function partsNote(data: Pick<OverviewData, 'people'>): string
export function meterRows(data: Pick<OverviewData, 'limits' | 'emails' | 'space'>): {
  icon: string
  name: string
  text: string
  note?: string
  share: number
  tight: boolean
}[]
export function brokeChart(data: Pick<OverviewData, 'days'>, today: string): Chart
export const brokeText: (n: number) => string
export function weekRows(
  data: Pick<OverviewData, 'days' | 'speed'>,
  today: string
): { icon: string; name: string; text: string; tone: Tone }[]
/** When somebody used the app the last time, and with what. Null for somebody who has never signed in. */
export function lastUse(person: Partial<Person>, today: string): { title: string; text: string } | null

export type OverviewState = { data: OverviewData | null; problem: string }
export type OverviewStore = {
  get: () => OverviewState
  subscribe: (listener: () => void) => () => void
  load: () => Promise<void>
}
export function createOverview(account: Account): OverviewStore

import type { Account } from './account.js'
import type { Server } from './control.js'
import type { ReportKind } from './report.js'

/** One mistake in one app, however often it happened. */
export type Report = {
  id: string
  /** Empty for the server's own mistakes, and for people who switched reports off. */
  who: string
  source: 'phone' | 'website' | 'server'
  kind: ReportKind
  what: string
  screen: string
  app: string
  system: string
  device: string
  count: number
  first: string
  last: string
  state: 'new' | 'seen' | 'solved'
}
export type WholeReport = Report & { place: string[]; note: string }
/** Bytes of the free database. */
export type Space = { used: number; most: number }
export type ReportsState = {
  list: Report[] | null
  space: Space | null
  /** Nothing with a server that cannot say it. */
  server: Server | null
  problem: string
}
export type Reports = {
  get: () => ReportsState
  subscribe: (listener: () => void) => () => void
  load: () => Promise<void>
  /** All of one report. It counts as seen from now on. */
  read: (report: Pick<Report, 'id'> & Partial<Report>) => Promise<WholeReport>
  solve: (report: Report) => Promise<WholeReport>
  remove: (report: Report) => Promise<void>
}
export function createReports(account: Account): Reports
export const isTight: (space: Space) => boolean
export function spaceText(space: Space): string
export const newReports: (list: Report[] | null) => number
export const reportWho: (report: Report) => string
export function reportTitle(report: Report): string
export function reportTime(at: string, today: string): string
export const reportLine: (report: Report) => string
export function reportFacts(report: Report, today: string): [string, string][]
export const reportText: (report: WholeReport, today: string) => string

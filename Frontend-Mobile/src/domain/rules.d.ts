import type { Account } from './account.js'

export type SwitchId = 'ai' | 'reports'
export type NumberId = 'answers' | 'help' | 'reports'
/** Without a day it is off until somebody switches it on. */
export type Off = { until?: string }
type Numbers = Partial<Record<NumberId, number>>
/** What was changed, for everyone or for one person. What is not in here is as it was from the start. */
export type Rules = {
  revision?: number
  off: Partial<Record<SwitchId, Off>>
  most: Numbers
  total: Numbers
}
/** One tap of the super admin. Without a value a number is again what it was from the start, or what everyone has. */
export type RuleChange =
  | { switch: SwitchId; on: boolean; until?: string }
  | { number: NumberId; most: number | null }
  | { number: NumberId; total: number | null }
/** Why something is off for a person: for their account or for everyone, and until which day. */
export type SwitchedOff = { by?: 'own' | 'all'; until?: string }
export type Left = { most: number; left: number; next: string }

export const switches: { id: SwitchId; name: string; icon: string; text: string; numbers: NumberId[] }[]
export const numbers: Record<
  NumberId,
  {
    name: string
    text: string
    per: 'day' | 'week'
    most: number
    highest: number
    /** For everybody together, where that is limited as well. */
    total?: number
    highestTotal?: number
  }
>
/** Without what is over. */
export const current: (rules: Rules | undefined, today: string) => Rules
/** The rules after a change. Only for tests. */
export function withChange(rules: Rules | undefined, change: RuleChange): Rules
export const hasRules: (rules?: Rules | null) => boolean
export function nextNumber(value: number, way: 1 | -1, highest: number): number
export const offChoices: (today: string) => { name: string; until?: string }[]
export const perText: (number: NumberId) => string
export const nowText: (number: NumberId) => string
export const offText: (off?: Off) => string
export function rulesText(own: Rules | undefined, today: string): string
export function rulesTitle(all: Rules | null, today: string): string
export function changedText(change: { switch: SwitchId; on: boolean; until?: string }): string
export function whyOff(id: SwitchId, off: SwitchedOff): string
export const leftText: (number: NumberId, left: Left) => string
export const usedText: (number: NumberId, used: number, most: number) => string

export type RulesState = {
  /** For everyone. Null until the server has answered. */
  all: Rules | null
  /** For one person, by their id. */
  own: Record<string, Rules>
  used: Numbers | null
  usedBy: Record<string, Numbers>
  problem: string
}
export type RulesStore = {
  get: () => RulesState
  subscribe: (listener: () => void) => () => void
  /** The rules of one person, or those for everyone. */
  load: (id?: string) => Promise<void>
  /** Gives back what leads to how it was. */
  change: (id: string, change: RuleChange) => Promise<RuleChange>
  /** One person gets what everyone has again. */
  same: (id: string) => Promise<void>
}
export function createRules(account: Account): RulesStore

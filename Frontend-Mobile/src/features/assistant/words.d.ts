import type { FilterChip } from '@/domain/filters.js'
import type { LedgerData } from '@/types'
import type { AIState, AnswerData, AssistantInfo, ProposalKind, ProposalState, Scope } from './types'

export const whyNot: (reason?: string) => string
export function aiState(info: AssistantInfo | null): AIState | ''
export const aiStates: Record<AIState, string>
export const ledes: Record<AIState, string>
export function noticeOf(reason?: string): string
export const insightProblem: (reason: string) => string
export function chipsOf(scope: Scope, db: LedgerData, today: string): FilterChip[]
export const without: (scope: Scope, drop: string[]) => Scope
export function copyOf(answer: AnswerData): string
export function questionsFor(db: LedgerData, today: string, ai?: boolean): { first: string[]; more: string[] }
export const proposalNames: Record<ProposalKind, [action: string, title: string]>
export const proposalStates: Record<Exclude<ProposalState, 'open'>, string>

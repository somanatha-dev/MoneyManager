import type { Me } from '@/types'

/** What this device remembers about an account. `out` is there when it has to be signed in to again. */
export type Listed = Pick<Me, 'id' | 'name' | 'email' | 'role'> & { out?: boolean }

export const mostAccounts: number
export const isList: (value: unknown) => value is Listed[]
export const withAccount: (list: Listed[], me: Pick<Me, 'id' | 'name' | 'email' | 'role'>) => Listed[]
export const withoutAccount: (list: Listed[], id: string) => Listed[]
export const signedOutOf: (list: Listed[], id: string) => Listed[]
export const letterOf: (item: { name: string }) => string
export const tintOf: (item: { id: string }) => string
export const lineOf: (item: Listed) => string
export const pickTitle: string
export const switchTitle: string
export const circlesTitle: (list: Listed[]) => string
export const addTitle: string
export const addText: string
export const addHelp: string
export const aliasOf: (email: string, word: string) => string
export const aliasHint: (email: string, word: string) => string

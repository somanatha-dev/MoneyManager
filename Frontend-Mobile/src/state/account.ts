import { createAccount, httpFor } from '@/domain/account.js'
import { request } from '@/lib/api'
import { thisPhone } from '@/lib/device'
import { secret } from '@/lib/secret'
import { disk } from './store'

/**
 * The ledger of whoever is signed in. It comes from the server. This phone keeps a copy, so the app opens with the
 * last figures at once, and a list of what was not sent yet.
 */
export const account = createAccount({ request, secret, disk, device: thisPhone })
export const assistantHttp = httpFor(account)

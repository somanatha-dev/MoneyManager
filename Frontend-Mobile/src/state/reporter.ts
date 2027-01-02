import { createOverview } from '@/domain/overview.js'
import { createReporter } from '@/domain/report.js'
import { createReports } from '@/domain/reports.js'
import { createRules } from '@/domain/rules.js'
import { modelOf, systemOf } from '@/lib/device'
import { shown } from '@/lib/shown'
import { appHeader } from '@/lib/version'
import { account } from './account'
import { disk } from './store'

/** Tells the super admin what broke. It is written to this phone first: an app that closes cannot send anything. */
export const reporter = createReporter({
  account,
  kept: disk,
  about: () => ({
    screen: [shown.page, shown.sheet].filter(Boolean).join(', '),
    app: appHeader.replace(/^\w+ /, ''),
    system: systemOf(),
    device: modelOf(),
  }),
})
/** What broke for others. Only the super admin gets an answer. */
export const reports = createReports(account)
/** What is switched off or limited, also only for the super admin. */
export const rules = createRules(account)
/** How the service is doing, in totals. Also only for the super admin. */
export const overview = createOverview(account)

type Handler = (error: unknown, isFatal?: boolean) => void
type Phone = {
  ErrorUtils?: { getGlobalHandler: () => Handler | undefined; setGlobalHandler: (handler: Handler) => void }
  HermesInternal?: { enablePromiseRejectionTracker?: (options: object) => void }
}
/** Mistakes outside of the pages, which would otherwise close the app or go by without a word. */
export function listenForErrors({ ErrorUtils, HermesInternal } = globalThis as Phone) {
  const before = ErrorUtils?.getGlobalHandler()
  ErrorUtils?.setGlobalHandler((error, isFatal) => {
    reporter.tell(isFatal ? 'crash' : 'error', error)
    before?.(error, isFatal)
  })
  // While developing, React Native listens to these itself and shows them.
  if (!__DEV__)
    HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_: number, error: unknown) => reporter.tell('error', error),
    })
}

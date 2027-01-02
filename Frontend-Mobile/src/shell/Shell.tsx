import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, type ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { Over } from '@/components/Over'
import { OnTheWay, Picker } from '@/features/accounts/Picker'
import { SignIn } from '@/features/profile/SignIn'
import { AppContext, ToastContext, type AppState, type Toast } from '@/state/app'
import { moves } from '@/state/account'
import { useLock } from '@/state/lock'
import { SheetsContext, type SheetStack } from '@/state/sheets'
import { useSeveral } from '@/state/useSeveral'
import { paletteFor } from '@/theme/palette'
import { ThemeProvider } from '@/theme/ThemeProvider'
import { themeDrawn } from '@/theme/turn'
import { Locked } from './Locked'
import { SheetHost } from './SheetHost'
import { ToastHost } from './ToastHost'

type ShellProps = { app: AppState; stack: SheetStack; toast: Toast | null; children: ReactNode; cover?: ReactNode }

const fill = StyleSheet.absoluteFill

/** Puts one set of figures on screen: the pages, then sheets and messages over them. `cover` hides it all. */
export function Shell({ app, stack, toast, children, cover }: ShellProps) {
  const { scheme, accounts, control } = app
  const { canvas } = paletteFor(scheme, control).page
  const { adding, choosing, going } = useSeveral()
  const covered = stack.sheets.length > 0 || accounts.signedOut || !!cover || !!adding || !!going
  const guard = useLock(accounts.signedOut ? '' : accounts.me.id)
  // While one account goes and another comes, its circle covers everything. The lock of the new one is next.
  const shut = (guard.locked || guard.covered) && !going
  const asksWho = !cover && (!!adding || (accounts.signedOut && !choosing && !going))
  const picks = !cover && !adding && accounts.signedOut && choosing
  const open = !cover && !adding && !accounts.signedOut
  useEffect(() => {
    if (Platform.OS !== 'web') SystemUI.setBackgroundColorAsync(canvas).catch(() => {})
    themeDrawn()
  }, [canvas])
  return (
    <AppContext value={app}>
      <ToastContext value={toast}>
        <SheetsContext value={stack}>
          <ThemeProvider scheme={scheme} control={control}>
            {/* What is open stays open below the lock, with everything that was typed. */}
            <View
              style={{ flex: 1 }}
              aria-hidden={shut}
              importantForAccessibility={shut ? 'no-hide-descendants' : 'auto'}
            >
              <View
                style={{ flex: 1, backgroundColor: canvas }}
                aria-hidden={covered}
                importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
              >
                {children}
              </View>
              {open && (
                <>
                  <ToastHost />
                  <SheetHost />
                  {stack.sheets.length > 0 && <StatusBar style="light" animated />}
                </>
              )}
              {/* What goes lies over what comes, so it fades and the other one is there. */}
              <Over style={fill}>{cover}</Over>
              <Over style={fill}>{picks && <Picker />}</Over>
              <Over style={fill}>
                {/* A new one each time, so that nothing typed for one account is there for the next. */}
                {asksWho && <SignIn key={adding ? 'add ' + adding.email : 'in'} />}
              </Over>
            </View>
            <Over style={fill}>{shut && <Locked asks={guard.locked} />}</Over>
            <Over style={fill} time={moves.leave} gentle>
              {!!going && <OnTheWay id={going} />}
            </Over>
          </ThemeProvider>
        </SheetsContext>
      </ToastContext>
    </AppContext>
  )
}

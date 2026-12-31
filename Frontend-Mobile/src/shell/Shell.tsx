import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { SignIn } from '@/features/profile/SignIn'
import { AppContext, ToastContext, type AppState, type Toast } from '@/state/app'
import { useLock } from '@/state/lock'
import { SheetsContext, type SheetStack } from '@/state/sheets'
import { paletteFor } from '@/theme/palette'
import { ThemeProvider } from '@/theme/ThemeProvider'
import { themeDrawn } from '@/theme/turn'
import { Locked } from './Locked'
import { SheetHost } from './SheetHost'
import { ToastHost } from './ToastHost'

type ShellProps = { app: AppState; stack: SheetStack; toast: Toast | null; children: ReactNode; cover?: ReactNode }

/** Puts one set of figures on screen: the pages, then sheets and messages over them. `cover` hides it all. */
export function Shell({ app, stack, toast, children, cover }: ShellProps) {
  const { scheme, accounts, control } = app
  const { canvas } = paletteFor(scheme, control).page
  const covered = stack.sheets.length > 0 || accounts.signedOut || !!cover
  const guard = useLock(accounts.signedOut ? '' : accounts.me.id)
  const shut = guard.locked || guard.covered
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
              {cover ? (
                cover
              ) : accounts.signedOut ? (
                <SignIn />
              ) : (
                <>
                  <ToastHost />
                  <SheetHost />
                  {stack.sheets.length > 0 && <StatusBar style="light" animated />}
                </>
              )}
            </View>
            {shut && <Locked asks={guard.locked} />}
          </ThemeProvider>
        </SheetsContext>
      </ToastContext>
    </AppContext>
  )
}

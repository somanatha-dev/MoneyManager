import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { SignIn } from '@/features/profile/SignIn'
import { AppContext, ToastContext, type AppState, type Toast } from '@/state/app'
import { SheetsContext, type SheetStack } from '@/state/sheets'
import { palette } from '@/theme/palette'
import { ThemeProvider } from '@/theme/ThemeProvider'
import { themeDrawn } from '@/theme/turn'
import { SheetHost } from './SheetHost'
import { ToastHost } from './ToastHost'

type ShellProps = { app: AppState; stack: SheetStack; toast: Toast | null; children: ReactNode; cover?: ReactNode }

/** Puts one set of figures on screen: the pages, then sheets and messages over them. `cover` hides it all. */
export function Shell({ app, stack, toast, children, cover }: ShellProps) {
  const { scheme, accounts } = app
  const { canvas } = palette[scheme].page
  const covered = stack.sheets.length > 0 || accounts.signedOut || !!cover
  useEffect(() => {
    if (Platform.OS !== 'web') SystemUI.setBackgroundColorAsync(canvas).catch(() => {})
    themeDrawn()
  }, [canvas])
  return (
    <AppContext value={app}>
      <ToastContext value={toast}>
        <SheetsContext value={stack}>
          <ThemeProvider scheme={scheme}>
            <View
              style={{ flex: 1, backgroundColor: canvas }}
              aria-hidden={covered}
              importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
            >
              {children}
            </View>
            {accounts.signedOut ? (
              <SignIn />
            ) : cover ? (
              cover
            ) : (
              <>
                <ToastHost />
                <SheetHost />
                {stack.sheets.length > 0 && <StatusBar style="light" animated />}
              </>
            )}
          </ThemeProvider>
        </SheetsContext>
      </ToastContext>
    </AppContext>
  )
}

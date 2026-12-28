import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useScreen } from '@/lib/useScreen'

export const dockHeight = 66

/** One place for every size decision, so all screens change shape at the same widths. */
export function useLayout() {
  const { width, height } = useScreen()
  const insets = useSafeAreaInsets()
  const wide = width >= 960
  const columns = width >= 700 ? 2 : 1
  return {
    width,
    height,
    insets,
    /** A narrow phone, where some rows need tighter text. */
    narrow: width < 360,
    /** Not enough height for everything, for example a phone on its side. */
    short: height < 700,
    columns,
    /** Room for a side rail instead of the dock. */
    wide,
    gutter: columns === 2 ? 20 : width >= 560 ? (width - 520) / 2 : 10,
    /** Space that keeps the end of a page clear of the dock. */
    dockSpace: wide ? 24 : dockHeight + Math.max(insets.bottom, 14) + 30,
  }
}

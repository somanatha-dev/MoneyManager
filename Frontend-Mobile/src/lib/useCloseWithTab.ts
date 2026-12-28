import { useNavigation } from 'expo-router'
import { useEffect } from 'react'

type Tabs = {
  getState: () => { index: number; routes: { name: string }[] }
  addListener: (event: 'state', listener: () => void) => () => void
}

/** Closes the page it is used on when another tab is opened, so `tab` always starts from its own first page. */
export function useCloseWithTab(tab: string) {
  const navigation = useNavigation<{ popToTop: () => void; getParent: () => Tabs | undefined }>()
  useEffect(() => {
    const tabs = navigation.getParent()
    // A page that opens over the tabs, such as Profile, leaves them as they are.
    return tabs?.addListener('state', () => {
      const { routes, index } = tabs.getState()
      if (routes[index].name !== tab) navigation.popToTop()
    })
  }, [navigation, tab])
}

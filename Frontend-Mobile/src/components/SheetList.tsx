import type { ReactElement, ReactNode } from 'react'
import { FlatList, View } from 'react-native'
import { Sheet } from './Sheet'

type SheetListProps<T> = {
  title: string
  data: T[]
  keyOf: (item: T) => string
  render: (item: T, index: number) => ReactElement
  empty: ReactElement
  /** Above the list, and scrolls with it. */
  intro?: ReactNode
  footer?: ReactNode
}

/** A sheet with a list. A long one draws only the rows near the screen, so it opens at once. */
export function SheetList<T>({ title, data, keyOf, render, empty, intro, footer }: SheetListProps<T>) {
  const head = intro ? <View style={{ gap: 16, marginBottom: 12 }}>{intro}</View> : undefined
  if (data.length <= 14)
    return (
      <Sheet {...{ title, footer }}>
        {head}
        {data.length ? data.map((item, i) => <View key={keyOf(item)}>{render(item, i)}</View>) : empty}
      </Sheet>
    )
  return (
    <Sheet {...{ title, footer }} tall still>
      <FlatList
        data={data}
        keyExtractor={keyOf}
        renderItem={({ item, index }) => render(item, index)}
        ListHeaderComponent={head}
        showsVerticalScrollIndicator={false}
        initialNumToRender={14}
        windowSize={7}
      />
    </Sheet>
  )
}

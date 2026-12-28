import { useState } from 'react'
import { SheetSlot } from '@/components/Sheet'
import { AppContext, useApp } from '@/state/app'
import { useSheets, type OpenSheet } from '@/state/sheets'
import { renderSheet } from './sheetList'

type SlotProps = { item: OpenSheet; back: boolean; covered: boolean; gone: () => void }

/** One open sheet. While it leaves, it keeps showing what it showed before, even if that is deleted. */
function Slot({ item, back, covered, gone }: SlotProps) {
  const app = useApp()
  const [held, hold] = useState(app)
  if (!item.leaving && held !== app) hold(app)
  return (
    <AppContext value={item.leaving ? held : app}>
      <SheetSlot value={{ back, covered, leaving: item.leaving, dismiss: () => app.close(), gone }}>
        {renderSheet(item.sheet, app)}
      </SheetSlot>
    </AppContext>
  )
}

export function SheetHost() {
  const { sheets, remove } = useSheets()
  const top = sheets.findLastIndex((item) => !item.leaving)
  return sheets.map((item, index) => (
    <Slot key={item.id} item={item} back={index > 0} covered={index < top} gone={() => remove(item.id)} />
  ))
}

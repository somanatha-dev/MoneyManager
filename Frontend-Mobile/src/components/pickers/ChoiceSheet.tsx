import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { RowItem } from '../cards'
import { Icon } from '../Icon'
import { Sheet } from '../Sheet'
import { feel } from '@/lib/haptics'

/** A list to choose one item from. */
export function ChoiceSheet({ title, value, options, choose }: SheetOptions['choice']) {
  const { close } = useApp()
  const { accentText } = useColors()
  return (
    <Sheet title={title}>
      {options.map((option, i) => (
        <RowItem
          key={option.value}
          first={!i}
          style={{ minHeight: 56 }}
          title={option.title}
          text={option.text}
          end={option.value === value && <Icon name="check" color={accentText} weight={2.4} />}
          onPress={() => {
            feel.select()
            choose(option.value)
            close()
          }}
        />
      ))}
    </Sheet>
  )
}

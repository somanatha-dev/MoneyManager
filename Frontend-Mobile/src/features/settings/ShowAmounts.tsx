import { Button, Buttons } from '@/components/buttons'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'

/** Asked before a form that would show an amount while amounts are hidden. */
export function ShowAmounts({ next }: SheetOptions['reveal']) {
  const { reveal, close } = useApp()
  return (
    <Sheet
      title="Amounts are hidden"
      footer={
        <Buttons>
          <Button grow onPress={() => close()}>
            Keep hidden
          </Button>
          <Button grow tone="primary" onPress={() => reveal(next)}>
            Show amounts
          </Button>
        </Buttons>
      }
    >
      <Text color="muted">This needs your amounts on screen.</Text>
    </Sheet>
  )
}

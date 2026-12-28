import { IconButton, TextButton } from '@/components/buttons'
import { Card, CardHead, Empty } from '@/components/cards'
import { Columns, Page, PageHead } from '@/components/Page'
import { billCards } from '@/domain/billCards.js'
import { BillDue } from '@/features/bills/BillDue'
import { useApp } from '@/state/app'
import { Blocks } from './Blocks'
import { BorrowingCard } from './Borrowing'
import { LimitCard } from './LimitCard'
import { OtherMoney } from './OtherMoney'

function BillsCard() {
  const { db, items, navigate, open } = useApp()
  const count = billCards(db, items).length
  return (
    <Card>
      <CardHead title="Bills">
        <TextButton onPress={() => (count ? navigate('Bills') : open('addBill'))}>
          {count ? `See all ${count}` : 'Add a bill'}
        </TextButton>
      </CardHead>
      {items.slice(0, 2).map((item, i) => (
        <BillDue key={item.key} item={item} first={!i} />
      ))}
      {!items.length && <Empty icon="calendar">{count ? 'Nothing is due.' : 'Rent, Wi-Fi or electricity.'}</Empty>}
    </Card>
  )
}

export function Plan() {
  const { assist, open } = useApp()
  return (
    <Page
      head={
        <PageHead title="Plan">
          <IconButton icon="search" label="Search" onPress={() => open('search')} />
        </PageHead>
      }
    >
      <Columns
        parts={[
          { key: 'blocks', node: <Blocks /> },
          { key: 'limit', node: <LimitCard /> },
          { key: 'assist', node: assist?.plan },
          { key: 'bills', side: 'right', node: <BillsCard /> },
          { key: 'borrowing', side: 'right', node: <BorrowingCard /> },
          { key: 'other', side: 'right', node: <OtherMoney /> },
        ]}
      />
    </Page>
  )
}

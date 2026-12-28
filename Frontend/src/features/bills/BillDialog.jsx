import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { AddBill } from './AddBill.jsx'
import { BillDetails } from './BillDetails.jsx'
import { EditBill, ResumeBill } from './EditBill.jsx'
import { Payment } from './Payment.jsx'

const sheets = { bill: BillDetails, payment: Payment, editBill: EditBill, resume: ResumeBill }

// Finds the newest copy of the bill. It may have changed while this sheet was waiting.
export function BillDialog({ modal, back }) {
  const { db, items } = useApp()
  if (modal.kind === 'addBill') return <AddBill modal={modal} back={back} />
  const b = db.bills.find((bill) => bill.id === modal.b?.id)
  const item = modal.item?.key ? items.find((other) => other.key === modal.item.key) : modal.item
  const needsItem = modal.kind === 'payment' || modal.kind === 'editBill'
  if (!b || (modal.item && !item && needsItem))
    return (
      <Dialog title="This bill changed" back={back}>
        <p className="lede">Close this to see the latest dates.</p>
      </Dialog>
    )
  const Sheet = sheets[modal.kind]
  return <Sheet b={b} item={item} back={back} onPaid={modal.onPaid} />
}

import { CreditCard } from 'lucide-react'
import { useEffect, useState } from 'react'
import { localize } from '../../i18n'
import type { CardSettlementDto } from '../../platform/types'
import { IconTile } from '../simple/categoryLook'
import { paidBills, settleCardDebt, type CardBillsClient } from './cardBills'
import '../add-data/addData.css'
import '../loans/loans.css'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`

/** One button for all bills the bank has paid to the yen. It stays a choice: a file with confirmed bills cannot be undone. */
export function PaidBillsOffer({ householdId, client, settlements, onChanged }: { readonly householdId: string; readonly client: CardBillsClient; readonly settlements: readonly CardSettlementDto[]; readonly onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  // Bills from before stay on screen until the page has read the ledger again.
  useEffect(() => setDone(new Set()), [settlements])
  const bills = paidBills(settlements).filter((bill) => !done.has(bill.statementId))
  if (bills.length === 0 && !notice) return null

  const confirm = async () => {
    setBusy(true); setNotice('')
    const confirmed = new Set<string>()
    try {
      for (const bill of bills) { await client.confirmCardPaymentLink(householdId, bill.statementId, bill.paymentId); confirmed.add(bill.statementId) }
      await settleCardDebt(client, householdId)
      setNotice(`${localize("支払済みにした請求")}: ${confirmed.size}`)
    } catch { setNotice(localize("途中で止まりました。もう一度押すと続きから始めます。")) }
    setDone(confirmed); setBusy(false); onChanged()
  }
  return <section className="panel loan-card" aria-label={localize("支払済みの請求")}>
    {bills.length > 0 && <ul className="add-data-files"><li className="add-data-line">
      <IconTile icon={CreditCard} tone="violet" />
      <div><strong>{localize("銀行の引落と金額がぴったり合う請求")}: {bills.length}</strong>
        <small>{yen(bills.reduce((sum, bill) => sum + bill.amountJpy, 0))} · {localize("確認後は、そのファイルの取り込みを取り消せません")}</small></div>
      <span className="add-data-choices"><button type="button" className="secondary-btn" disabled={busy} onClick={() => void confirm()}>{localize("すべて支払済みにする")}</button></span>
    </li></ul>}
    {notice && <p className="add-data-note" role="status">{notice}</p>}
  </section>
}

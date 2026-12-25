import { CreditCard } from 'lucide-react'
import { useEffect, useState } from 'react'
import { localize } from '../../i18n'
import { IconTile } from '../simple/categoryLook'
import { separatePayPayCard, walletHidesCard, type PayPayCardClient } from './payPayCard'
import '../add-data/addData.css'
import '../loans/loans.css'

const yen = (value: number) => `${value < 0 ? '−' : ''}¥${Math.abs(value).toLocaleString('ja-JP')}`

/** Offers once to take the PayPay Card's payments out of the wallet; later files are sorted when they are added. */
export function PayPayCardOffer({ householdId, client, revision, onChanged }: { readonly householdId: string; readonly client: PayPayCardClient; readonly revision: number; readonly onChanged: () => void }) {
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof walletHidesCard>>>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    walletHidesCard(client, householdId).then((next) => { if (active) setOffer(next) }, () => { if (active) setOffer(null) })
    return () => { active = false }
  }, [client, householdId, revision])
  if (!offer && !notice) return null

  const separate = async () => {
    setProgress(0); setNotice('')
    try {
      const result = await separatePayPayCard(client, householdId, (done, total) => setProgress(Math.floor(done / total * 100)))
      if (result) {
        setOffer(null)
        setNotice([`${localize("PayPayカードに移した支払い")}: ${result.moved.toLocaleString('ja-JP')}`, `${localize("カードの未払い")} ${yen(result.owedJpy)}`, `${localize("ウォレットの残高")} ${yen(result.walletJpy)}`, result.skipped > 0 && `${localize("移せなかった取引")}: ${result.skipped}`].filter(Boolean).join(' · '))
      }
    } catch { setNotice(localize("途中で止まりました。もう一度押すと続きから始めます。")) }
    setProgress(null); onChanged()
  }
  return <section className="panel loan-card" aria-label={localize("PayPayカード")}>
    {offer && <ul className="add-data-files"><li className="add-data-line">
      <IconTile icon={CreditCard} tone="violet" />
      <div><strong>{localize("PayPayカードの支払いがウォレットに入っています")}</strong>
        <small>{localize("銀行で払ったカード代金")}: {offer.bills.toLocaleString('ja-JP')}{localize("件")} · {yen(offer.billedJpy)}</small></div>
      <span className="add-data-choices"><button type="button" className="secondary-btn" disabled={progress !== null} onClick={() => void separate()}>{progress === null ? localize("カードを分ける") : `${progress}%`}</button></span>
    </li></ul>}
    {notice && <p className="add-data-note" role="status">{notice}</p>}
  </section>
}

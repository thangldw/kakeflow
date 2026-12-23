import { useCallback, useEffect, useState } from 'react'
import { localize } from '../../../i18n'
import { payeePriceRise, type FixedCostReviewDto } from '../../fixed-costs/platform'
import { CategoryIcon } from '../categoryLook'

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`

const cadenceLabel = (cadence: string) => cadence === 'WEEKLY' ? localize("毎週") : cadence === 'BIWEEKLY' ? localize("隔週") : cadence === 'QUARTERLY' ? localize("四半期") : cadence === 'ANNUAL' ? localize("毎年") : localize("毎月")

/** What goes out on its own every month, and what has become more expensive. */
export function SimpleFixed({ load, revision, onOpenDetailed }: { readonly load: () => Promise<FixedCostReviewDto>; readonly revision: number; readonly onOpenDetailed: () => void }) {
  const [data, setData] = useState<FixedCostReviewDto | null>(null)
  const [failed, setFailed] = useState(false)
  const read = useCallback(() => load().then((next) => { setData(next); setFailed(false) }, () => setFailed(true)), [load])
  useEffect(() => {
    let active = true
    load().then((next) => { if (active) { setData(next); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [load, revision])

  const payees = data ? data.segments.flatMap((segment) => segment.topPayees).sort((left, right) => right.latestAmountJpy - left.latestAmountJpy) : []
  return <div className="simple-page">
    {failed ? <div className="simple-card simple-empty" role="alert"><p>{localize("読み込めませんでした")}</p><button type="button" className="secondary-btn" onClick={() => void read()}>{localize("再読み込み")}</button></div>
      : !data ? <div className="simple-card simple-empty" role="status"><p>{localize("読み込み中…")}</p></div>
        : <>
          <section className="simple-card simple-budget-total">
            <p>{localize("毎月の固定費（直近3か月の平均）")}</p>
            <strong>{yen(data.totals.recentThreeAverageJpy)}</strong>
            <small>{localize("1年にすると")} {yen(data.totals.annualizedJpy)}</small>
          </section>
          <section className="simple-card">
            <h2 className="simple-panel-title">{localize("くり返している支払い")}</h2>
            {payees.length === 0 ? <p className="simple-note">{localize("まだ見つかりません。記録が数か月たまると表示されます。")}</p>
              : <ul className="simple-envelopes">{payees.map((payee) => {
                const rise = payeePriceRise(payee)
                return <li key={payee.normalizedPayee}><div className="simple-envelope">
                  <CategoryIcon name={payee.expenseCategoryNames[0]} />
                  <span><strong>{payee.displayPayee}</strong><small>{cadenceLabel(payee.cadence)}{rise ? <em className="simple-over-amount"> ・ {localize("値上がり")} +{yen(rise.diffJpy)}</em> : null}</small></span>
                  <b>{yen(payee.latestAmountJpy)}</b>
                </div></li>
              })}</ul>}
          </section>
        </>}
    <button type="button" className="simple-link" onClick={onOpenDetailed}>{localize("くわしい分析を見る")}</button>
  </div>
}

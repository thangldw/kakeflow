import { localize, localizeName } from '../../i18n'
import { KakeChanFace } from '../simple/KakeChan'
import type { Advice, MonthReview } from './monthReview'
import { mainReason } from './wrapUpReview'

const yen = (value: number) => `¥${Math.round(value).toLocaleString('ja-JP')}`

function oneThing(advice: Advice | undefined): string {
  switch (advice?.kind) {
    case 'CATEGORY': return `${localize("いつもの金額に戻す")}: ${localizeName(advice.name)} (−${yen(advice.perMonthJpy)})`
    case 'FREQUENT': return `${localize("行く回数を半分にする")}: ${advice.name} (−${yen(advice.perMonthJpy)})`
    case 'FIXED': return `${localize("使っていない定期払いをやめる")}: ${advice.names.join(', ')}`
    default: return localize("このままで大丈夫。よくできました！")
  }
}

/** Half a minute with Kake-chan: how the month went, why, and one thing for the next. */
export function WrapUp({ month, review, onOpen, onDone }: { readonly month: string; readonly review: MonthReview; readonly onOpen?: () => void; readonly onDone?: () => void }) {
  const gap = Math.abs(review.spentJpy - review.usualJpy!)
  const reason = mainReason(review)
  const difference = reason && reason.usualJpy !== null ? reason.amountJpy - reason.usualJpy : 0
  return <section className="simple-card overview-wrap" aria-label={localize("月のまとめ")}>
    <KakeChanFace mood={review.verdict === 'MORE' ? 'worried' : review.verdict === 'LESS' ? 'happy' : 'calm'} />
    <div>
      <h2>{localize("月のまとめ")} {Number(month.slice(5))}/{month.slice(0, 4)}</h2>
      <ol>
        <li><strong>{review.verdict === 'NORMAL' ? localize("いつもと同じくらい") : `${review.verdict === 'MORE' ? localize("いつもより多い") : localize("いつもより少ない")} ${yen(gap)}`}</strong> <small>{localize("合計")} {yen(review.spentJpy)}</small></li>
        {reason && <li>{review.verdict === 'NORMAL' ? localize("一番使ったもの") : localize("主な理由")}: <strong>{localizeName(reason.name)}</strong> <small>{yen(reason.amountJpy)}{difference !== 0 && ` (${difference > 0 ? '+' : '−'}${yen(Math.abs(difference))})`}</small></li>}
        <li>{localize("来月の一つだけ")}: <strong>{oneThing(review.advice[0])}</strong></li>
      </ol>
      {(onOpen || onDone) && <p>{onOpen && <button type="button" className="secondary-btn" onClick={onOpen}>{localize("この月を見る")}</button>}{onDone && <button type="button" className="text-btn" onClick={onDone}>{localize("読みました")}</button>}</p>}
    </div>
  </section>
}

import { Scale } from 'lucide-react'
import { useEffect, useState } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import type { SecuritiesClient } from '../add-data/securities'
import { IconTile } from '../simple/categoryLook'
import { tokyoDate } from '../simple/homeMath'
import { borrowedReturn, type BorrowedReturn, type BorrowedReturnState } from './borrowedReturn'

export type HoldingsClient = Pick<SecuritiesClient, 'listSnapshots' | 'queryHistory'>
type Holdings = { readonly snapshots: Awaited<ReturnType<HoldingsClient['listSnapshots']>>; readonly trades: Awaited<ReturnType<HoldingsClient['queryHistory']>>['events'] }

const yen = (value: number) => `${value < 0 ? '−' : ''}¥${Math.abs(Math.round(value)).toLocaleString('ja-JP')}`
const signed = (value: number) => `${value > 0 ? '+' : ''}${yen(value)}`
const day = (date: string) => `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}/${date.slice(0, 4)}`

/** Is investing with borrowed money paying off? One answer, and the sum behind it. */
export function BorrowedReturnLine({ householdId, loan, rows, accounts, securities, revision }: { readonly householdId: string; readonly loan: string; readonly rows: readonly TransactionRowDto[]; readonly accounts: readonly AccountDto[]; readonly securities: HoldingsClient; readonly revision: number }) {
  const [holdings, setHoldings] = useState<Holdings | 'FAILED' | null>(null)
  useEffect(() => {
    let active = true
    Promise.all([securities.listSnapshots(householdId), securities.queryHistory({ householdId })]).then(([snapshots, history]) => { if (active) setHoldings({ snapshots, trades: history.events }) }, () => { if (active) setHoldings('FAILED') })
    return () => { active = false }
  }, [householdId, revision, securities])
  // Without a securities account the loan was for something else.
  if (holdings === null || !accounts.some((account) => account.accountSubtype === 'SECURITIES')) return null
  if (holdings === 'FAILED') return <Reason text={localize("投資の記録を読み込めませんでした。")} />
  const state = borrowedReturn(rows, accounts, loan, holdings.snapshots, holdings.trades, tokyoDate())
  return state.kind === 'RESULT' ? <Result result={state} /> : <Reason text={reasonFor(state)} />
}

function reasonFor(state: Exclude<BorrowedReturnState, BorrowedReturn>): string {
  switch (state.kind) {
    case 'NO_HOLDINGS': return localize("証券会社の資産残高ファイルを追加すると計算できます。")
    case 'NO_DEPOSITS': return localize("証券口座に入れたお金が帳簿にありません。銀行の明細を追加してください。")
    case 'DEPOSITS_START_LATE': return `${localize("最初の売買より前の入金が帳簿にないため、まだ計算できません。その頃の銀行の明細を追加してください。")} (${localize("最初の売買")} ${day(state.firstTradeOn)} · ${localize("最初の入金")} ${day(state.firstDepositOn)})`
  }
}

function Reason({ text }: { readonly text: string }) {
  return <li className="add-data-line"><IconTile icon={Scale} tone="slate" /><div><strong>{localize("借りて投資した結果")}</strong><small>{text}</small></div></li>
}

function Result({ result }: { readonly result: BorrowedReturn }) {
  return <li className="add-data-line borrowed-return">
    <IconTile icon={Scale} tone={result.netJpy < 0 ? 'rose' : 'green'} />
    <div>
      <strong>{localize("借りて投資した結果")} · {result.netJpy < 0 ? localize("損") : localize("得")} {signed(result.netJpy)}</strong>
      <small>{day(result.from)} – {day(result.asOf)}</small>
      <dl>
        <div><dt>{localize("投資で増えた・減ったお金")}</dt><dd>{signed(result.gainJpy)}</dd></div>
        <div><dt>{localize("ローンの利息")}{result.lastInterestOn && <small> ({localize("最後の利息")} {day(result.lastInterestOn)})</small>}</dt><dd>{signed(-result.interestJpy)}</dd></div>
      </dl>
      <details><summary>{localize("計算のしかた")}</summary>
        <p>{localize("今の評価額")} {yen(result.valueJpy)} − {localize("入れたお金から出したお金を引いた額")} {yen(result.investedJpy)} = {signed(result.gainJpy)}</p>
        <p>{localize("手数料・税金・証券口座に入った配当は、評価額にすでに含まれています。まだ売っていない分の税金は引いていません。")}</p>
        <p>{localize("ローンの利息は全額を引いています。")} {localize("その日の借入残高")}: {yen(result.owedJpy)}</p>
        {result.lastInterestOn === null && <p>{localize("利息がまだ記録されていません。ローンの取引履歴のPDFを追加してください。")}</p>}
        {!result.checked && <p>{localize("売買の履歴がないため、最初の入金から帳簿にあるかは確認できていません。")}</p>}
        {result.withoutValue.length > 0 && <p>{localize("資産残高がないため含めていない口座")}: {result.withoutValue.map(localizeName).join(', ')}</p>}
      </details>
    </div>
  </li>
}

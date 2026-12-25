import type { AccountDto, TransactionRowDto } from '../../platform/types'
import type { BrokerageEventDto } from '../investments/brokeragePlatform'
import type { PortfolioSnapshotSummaryDto } from '../investments/portfolioPlatform'
import { securitiesGain } from '../overview/securitiesValue'

type Snapshot = Pick<PortfolioSnapshotSummaryDto, 'accountId' | 'asOf' | 'marketValueJpy'>
type Row = Pick<TransactionRowDto, 'occurredOn' | 'amountJpy' | 'debitAccountId' | 'creditAccountId' | 'transactionType'>
type Trade = Pick<BrokerageEventDto, 'accountId' | 'tradeDate' | 'settlementDate'>

export interface BorrowedReturn {
  readonly kind: 'RESULT'
  /** First money put in, and the day of the newest holdings file. */
  readonly from: string
  readonly asOf: string
  /** Money put in less money taken out. */
  readonly investedJpy: number
  readonly valueJpy: number
  /** Value plus everything taken out, less everything put in: fees, taxes and dividends are already inside. */
  readonly gainJpy: number
  readonly interestJpy: number
  readonly lastInterestOn: string | null
  readonly owedJpy: number
  readonly netJpy: number
  /** False when no trade history is there to show that the deposits go back to the first purchase. */
  readonly checked: boolean
  /** Securities accounts left out because their holdings were never added. */
  readonly withoutValue: readonly string[]
}
/** A figure built on missing deposits would call borrowed or saved money a profit, so there is none. */
export type BorrowedReturnState = BorrowedReturn | { readonly kind: 'NO_HOLDINGS' | 'NO_DEPOSITS' } | { readonly kind: 'DEPOSITS_START_LATE'; readonly firstTradeOn: string; readonly firstDepositOn: string }

const dayOf = (trade: Trade) => trade.tradeDate ?? trade.settlementDate

/** What was earned on the securities, less what the loan cost up to the same day. */
export function borrowedReturn(rows: readonly Row[], accounts: readonly AccountDto[], loan: string, snapshots: readonly Snapshot[], trades: readonly Trade[], today: string): BorrowedReturnState {
  const known = snapshots.filter((snapshot) => snapshot.asOf.slice(0, 10) <= today)
  const latest = new Map<string, Snapshot>()
  for (const snapshot of known) if (snapshot.asOf > (latest.get(snapshot.accountId)?.asOf ?? '')) latest.set(snapshot.accountId, snapshot)
  if (latest.size === 0) return { kind: 'NO_HOLDINGS' }
  let from = '9999-12-31'
  for (const accountId of latest.keys()) {
    const firstDepositOn = rows.filter((row) => row.debitAccountId === accountId && row.creditAccountId !== accountId).map((row) => row.occurredOn).sort()[0]
    if (!firstDepositOn) return { kind: 'NO_DEPOSITS' }
    const firstTradeOn = trades.filter((trade) => trade.accountId === accountId).map(dayOf).filter((day) => day !== null).sort()[0]
    if (firstTradeOn && firstTradeOn < firstDepositOn) return { kind: 'DEPOSITS_START_LATE', firstTradeOn, firstDepositOn }
    if (firstDepositOn < from) from = firstDepositOn
  }
  const asOf = [...latest.values()].map((snapshot) => snapshot.asOf.slice(0, 10)).sort().at(-1)!
  const valueJpy = [...latest.values()].reduce((sum, snapshot) => sum + snapshot.marketValueJpy, 0)
  const gainJpy = securitiesGain(known, rows, today)
  let interestJpy = 0, owedJpy = 0
  let lastInterestOn: string | null = null
  for (const row of rows) {
    if (row.occurredOn > asOf || row.debitAccountId === row.creditAccountId) continue
    const change = row.creditAccountId === loan ? row.amountJpy : row.debitAccountId === loan ? -row.amountJpy : 0
    owedJpy += change
    if (change === 0 || row.transactionType !== 'EXPENSE') continue
    interestJpy += change
    if (lastInterestOn === null || row.occurredOn > lastInterestOn) lastInterestOn = row.occurredOn
  }
  return {
    kind: 'RESULT', from, asOf, valueJpy, gainJpy, investedJpy: valueJpy - gainJpy, interestJpy, lastInterestOn, owedJpy, netJpy: gainJpy - interestJpy,
    checked: [...latest.keys()].every((accountId) => trades.some((trade) => trade.accountId === accountId && dayOf(trade) !== null)),
    withoutValue: accounts.filter((account) => account.accountSubtype === 'SECURITIES' && !latest.has(account.id) && rows.some((row) => row.debitAccountId === account.id || row.creditAccountId === account.id)).map((account) => account.name),
  }
}

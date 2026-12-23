import type { TransactionRowDto } from '../../platform/types'
import { normalizeMerchant } from '../classification/localCategorySuggestion'

/** Tags kept with the payment itself, so every device sees them. Stored values, never translated. */
export const REFUND_WAITING = '返金待ち'
export const REFUND_DONE = '返金済み'
export const REFUND_LATE_DAYS = 30

export interface RefundWait {
  readonly id: string
  readonly name: string
  readonly amountJpy: number
  readonly occurredOn: string
  readonly days: number
  readonly late: boolean
  /** The money that came back: the full amount, on the same card or from the same shop. */
  readonly backOn: string | null
  /** Something smaller from the same shop: only the person can tell whether that is it. */
  readonly partJpy: number | null
}

const shop = (row: TransactionRowDto) => normalizeMerchant(row.payee?.trim() || row.description?.trim() || '')
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** Matches each payment waiting for its money with what came back since. One refund settles one payment. */
export function findRefunds(rows: readonly TransactionRowDto[], today: string): readonly RefundWait[] {
  const refunds = rows.filter((row) => row.transactionType === 'REFUND').sort((left, right) => left.occurredOn.localeCompare(right.occurredOn))
  const used = new Set<string>()
  const settle = (payment: TransactionRowDto) => {
    const later = refunds.filter((refund) => !used.has(refund.id) && refund.occurredOn >= payment.occurredOn)
    const equal = later.filter((refund) => refund.amountJpy === payment.amountJpy)
    const back = equal.find((refund) => shop(refund) === shop(payment)) ?? equal.find((refund) => payment.creditAccountId !== null && refund.debitAccountId === payment.creditAccountId)
    if (back) used.add(back.id)
    return { back, part: later.find((refund) => shop(payment) !== '' && shop(refund) === shop(payment) && refund.amountJpy < payment.amountJpy) }
  }
  const byDate = [...rows].sort((left, right) => left.occurredOn.localeCompare(right.occurredOn))
  // A refund that already settled an earlier payment cannot settle another one.
  byDate.filter((row) => row.tags.includes(REFUND_DONE)).forEach(settle)
  return byDate.filter((row) => row.tags.includes(REFUND_WAITING)).map((row) => {
    const { back, part } = settle(row)
    const waited = Math.max(0, days(row.occurredOn, today))
    return { id: row.id, name: row.payee?.trim() || row.description?.trim() || '', amountJpy: row.amountJpy, occurredOn: row.occurredOn, days: waited, late: !back && waited >= REFUND_LATE_DAYS, backOn: back?.occurredOn ?? null, partJpy: back ? null : part?.amountJpy ?? null }
  })
}

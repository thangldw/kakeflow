import type { AccountDto, StartImportDto, TransactionRowDto } from '../../platform/types'
import { cardFor, isPayPayCardBill, payPayWallet } from '../import/bankMovements'

type Candidate = StartImportDto['candidates'][number]
/** Statement days and refunds shift a little between months. */
const TOLERANCE = 0.25

const monthBefore = (date: string) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)

/**
 * The PayPay history already lists what was paid through the app with the PayPay Card, booked from the wallet. The card's
 * bill at the bank is that same money, so counting it as spending would count it twice. It is only taken for a transfer
 * into the wallet when the bills of that day are about what the wallet paid in the month they are for.
 */
export function markWalletCardBills(candidates: readonly Candidate[], accounts: readonly AccountDto[], history: readonly TransactionRowDto[]): readonly Candidate[] {
  const wallet = payPayWallet(accounts)
  if (!wallet) return candidates
  const banks = new Set(accounts.filter((account) => account.accountSubtype === 'BANK').map((account) => account.id))
  const isBill = (item: Candidate) => item.direction === 'OUT' && banks.has(item.accountId ?? '') && isPayPayCardBill(item.merchantRaw ?? '') && !cardFor(item.merchantRaw ?? '', accounts)
  const billed = new Map<string, number>()
  for (const item of candidates) if (isBill(item)) billed.set(item.occurredOn, (billed.get(item.occurredOn) ?? 0) + item.amountJpy)
  if (billed.size === 0) return candidates
  const paid = new Map<string, number>()
  for (const row of history) {
    const amount = row.transactionType === 'EXPENSE' && row.creditAccountId === wallet.id ? row.amountJpy : row.transactionType === 'REFUND' && row.debitAccountId === wallet.id ? -row.amountJpy : 0
    if (amount !== 0) paid.set(row.occurredOn.slice(0, 7), (paid.get(row.occurredOn.slice(0, 7)) ?? 0) + amount)
  }
  const known = (date: string) => {
    const spent = paid.get(monthBefore(date)) ?? 0
    return spent > 0 && Math.abs(billed.get(date)! - spent) <= spent * TOLERANCE
  }
  // The ledger refuses a file with a transfer that counts.
  return candidates.map((item) => isBill(item) && known(item.occurredOn) ? { ...item, suggestedTransactionType: 'TRANSFER' as const, calculationTarget: false } : item)
}

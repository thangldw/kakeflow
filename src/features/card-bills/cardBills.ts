import { localize } from '../../i18n'
import type { AccountDto, CardSettlementDto, ManualJournalEntryInputDto, PlatformClient, TransactionRowDto } from '../../platform/types'
import { dayBefore, ensureEquityAccount } from '../add-data/openingBalance'
import { isPayPayCardBill } from '../import/bankMovements'
import { sha256Text } from '../import/importService'
import { loadAllRows } from '../tidy/tidyMerchants'

export type CardBillsClient = Pick<PlatformClient, 'listAccounts' | 'createAccount' | 'queryTransactions' | 'getTransactionDetail' | 'createManualTransaction' | 'updateTransaction' | 'listCardSettlements' | 'confirmCardPaymentLink'>

export interface PaidBill { readonly statementId: string; readonly paymentId: string; readonly amountJpy: number }

/** Bills the bank paid to the yen, where one bill and one payment fit each other and nothing else. */
export function paidBills(settlements: readonly CardSettlementDto[]): readonly PaidBill[] {
  const pairs = settlements.filter((bill) => bill.payments.length === 0 && bill.outstandingAmountJpy > 0)
    .flatMap((bill) => bill.eligiblePayments.filter((payment) => payment.paymentAmountJpy === bill.statementAmountJpy)
      .map((payment) => ({ statementId: bill.id, paymentId: payment.paymentId, amountJpy: payment.paymentAmountJpy })))
  const once = (key: 'statementId' | 'paymentId', value: string) => pairs.filter((pair) => pair[key] === value).length === 1
  return pairs.filter((pair) => once('statementId', pair.statementId) && once('paymentId', pair.paymentId))
}

/** Rakuten Card closes at the end of the month and is paid on the 27th of the next, or the first working day after it. */
const CLOSES_WITH_MONTH = /楽天|rakuten/i

const openingId = async (cardId: string) => `cardbills-open-${(await sha256Text(cardId)).slice(0, 40)}`

/** The last day the latest payment covers, or null when the books do not say. */
function paidThrough(card: AccountDto, last: TransactionRowDto, settlements: readonly CardSettlementDto[]): string | null {
  const paid = settlements.filter((bill) => bill.cardAccountId === card.id && [...bill.payments, ...bill.eligiblePayments]
    .some((payment) => payment.bankTransactionId === last.id && payment.paymentAmountJpy === bill.statementAmountJpy))
  if (paid.length === 1) return paid[0].periodEnd
  if (paid.length === 0 && CLOSES_WITH_MONTH.test(card.name) && Number(last.occurredOn.slice(8)) >= 20) return dayBefore(`${last.occurredOn.slice(0, 7)}-01`)
  return null
}

/**
 * A card's files often go back further than the bank's, so the bills paid before the bank's first line look unpaid for
 * ever. So do points and discounts, which lower a bill but not the purchases. Right after a payment only what was bought
 * since the billed period is owed; the rest is booked as one adjustment, outside income and spending. Every new file
 * works it out again. The PayPay Card has its own way, because its payments come from the wallet's history.
 */
export async function settleCardDebt(client: CardBillsClient, householdId: string): Promise<boolean> {
  const [accounts, ledger, cash] = await Promise.all([client.listAccounts(householdId), loadAllRows(client.queryTransactions, householdId), loadAllRows(client.queryTransactions, householdId, {}, 'CASH')])
  const payments = cash.filter((row) => row.transactionType === 'CARD_PAYMENT')
  const cards = accounts.filter((account) => account.accountKind === 'LIABILITY' && account.accountSubtype === 'CREDIT_CARD' && payments.some((row) => row.debitAccountId === account.id))
  if (cards.length === 0) return false
  const settlements = await client.listCardSettlements(householdId)
  let changed = false
  for (const card of cards) {
    const paid = payments.filter((row) => row.debitAccountId === card.id).sort((left, right) => left.occurredOn.localeCompare(right.occurredOn))
    if (paid.some((row) => isPayPayCardBill(row.payee ?? ''))) continue
    const through = paidThrough(card, paid.at(-1)!, settlements)
    if (!through) continue
    const id = await openingId(card.id)
    const own = ledger.filter((row) => row.id !== id && row.transactionType !== 'CARD_PAYMENT' && row.debitAccountId !== row.creditAccountId)
    const bought = own.filter((row) => row.occurredOn <= through)
      .reduce((sum, row) => sum + (row.creditAccountId === card.id ? row.amountJpy : row.debitAccountId === card.id ? -row.amountJpy : 0), 0)
    // Without a purchase on the card there is no statement to compare with.
    if (!own.some((row) => row.creditAccountId === card.id)) continue
    const amount = bought - paid.reduce((sum, row) => sum + row.amountJpy, 0)
    const occurredOn = dayBefore(`${paid[0].occurredOn.slice(0, 7)}-01`)
    const existing = ledger.some((row) => row.id === id) ? await client.getTransactionDetail(householdId, id) : null
    const booked = existing?.entries.reduce((sum, entry) => entry.accountId !== card.id ? sum : sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0) ?? 0
    if (existing ? !existing.calculationTarget && existing.occurredOn === occurredOn && booked === amount : amount === 0) continue

    const equity = await ensureEquityAccount(client, householdId, await client.listAccounts(householdId))
    // Nothing can be worth zero in the ledger: then an entry that moves nothing stays.
    const [debit, credit] = amount === 0 ? [equity, equity] : amount > 0 ? [card.id, equity] : [equity, card.id]
    const entry = (side: 'DEBIT' | 'CREDIT', accountId: string): ManualJournalEntryInputDto => ({ id: globalThis.crypto.randomUUID(), accountId, side, amountJpy: Math.abs(amount) || 1 })
    const booking = {
      householdId, occurredOn, postedOn: null, transactionType: 'ADJUSTMENT' as const, payee: localize("開始残高"), description: null,
      attributionKind: 'HOUSEHOLD' as const, attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
      entries: [entry('DEBIT', debit), entry('CREDIT', credit)],
    }
    if (!existing) await client.createManualTransaction({ ...booking, id })
    // New entries always count at first; only an update can take them out of the month's figures.
    await client.updateTransaction({ ...booking, transactionId: id, calculationTarget: false })
    changed = true
  }
  return changed
}

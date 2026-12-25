import { localize } from '../../i18n'
import { sha256Text } from '../import/importService'
import type { BankTransactionCandidate } from '../../ingestion/types'
import type { AccountDto, ManualJournalEntryInputDto, PlatformClient } from '../../platform/types'

export type OpeningBalanceClient = Pick<PlatformClient, 'queryAccountLedgerBalances' | 'getTransactionDetail' | 'createManualTransaction' | 'updateTransaction' | 'createAccount'>

export interface StatementBalance { readonly from: string; readonly to: string; readonly closingJpy: number }

/** The balance a bank file ends with. Null unless every line has one and they follow from each other in exactly one order. */
export function statementBalance(records: readonly unknown[]): StatementBalance | null {
  const lines: { date: string; delta: number; balance: number }[] = []
  for (const record of records as readonly BankTransactionCandidate[]) {
    if (record.kind !== 'bank-transaction' || !record.transactionDate || record.balance === null) return null
    lines.push({ date: record.transactionDate, delta: (record.incomingAmount ?? 0) - (record.outgoingAmount ?? 0), balance: record.balance })
  }
  if (lines.length === 0) return null
  const follows = (list: typeof lines) => list.slice(1).every((line, index) => line.date >= list[index].date && line.balance === list[index].balance + line.delta)
  const orders = [lines, [...lines].reverse()].filter(follows)
  if (orders.length === 0 || new Set(orders.map((list) => list.at(-1)!.balance)).size > 1) return null
  return { from: orders[0][0].date, to: orders[0].at(-1)!.date, closingJpy: orders[0].at(-1)!.balance }
}

/** The same id every time for the same account, within the 64 characters the ledger allows. */
export async function openingBalanceId(ownerId: string): Promise<string> { return `opening-${(await sha256Text(ownerId)).slice(0, 40)}` }

export function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}

/** The account that opening balances are booked against. */
export async function ensureEquityAccount(client: Pick<OpeningBalanceClient, 'createAccount'>, householdId: string, accounts: readonly AccountDto[]): Promise<string> {
  const id = await openingBalanceId(`${householdId}/equity`)
  if (!accounts.some((account) => account.id === id)) {
    await client.createAccount({ id, householdId, name: localize("開始残高"), accountKind: 'EQUITY', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' })
  }
  return id
}

/**
 * Books what the account held before its earliest file, so that the ledger ends where the bank does. There is one such
 * entry per account, found by its id; a file that goes further back moves it, a later file leaves it alone. It is an
 * adjustment outside the calculations, never income. Returns whether the ledger changed.
 */
export async function settleOpeningBalance(client: OpeningBalanceClient, householdId: string, accountId: string, statement: StatementBalance, accounts: readonly AccountDto[]): Promise<boolean> {
  const id = await openingBalanceId(accountId)
  const occurredOn = dayBefore(statement.from)
  const existing = await client.getTransactionDetail(householdId, id).catch(() => null)
  if (existing && !existing.calculationTarget && existing.occurredOn < occurredOn) return false
  const ledger = (await client.queryAccountLedgerBalances(householdId, statement.to)).find((row) => row.accountId === accountId)
  if (!ledger) return false
  const booked = existing && existing.occurredOn <= statement.to
    ? existing.entries.reduce((sum, entry) => entry.accountId !== accountId ? sum : sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0) : 0
  const openingJpy = statement.closingJpy - (ledger.balanceJpy - booked)
  if (existing ? !existing.calculationTarget && existing.occurredOn === occurredOn && openingJpy === booked : openingJpy === 0) return false

  const equityId = await ensureEquityAccount(client, householdId, accounts)
  const entry = (side: 'DEBIT' | 'CREDIT', account: string): ManualJournalEntryInputDto => ({ id: globalThis.crypto.randomUUID(), accountId: account, side, amountJpy: Math.abs(openingJpy) || 1 })
  // Nothing can be deleted or be worth zero: an account that turns out to start empty keeps an entry that moves nothing.
  const [debit, credit] = openingJpy === 0 ? [equityId, equityId] : openingJpy > 0 ? [accountId, equityId] : [equityId, accountId]
  const booking = {
    householdId, occurredOn, postedOn: null, transactionType: 'ADJUSTMENT' as const, payee: localize("開始残高"), description: null,
    attributionKind: 'HOUSEHOLD' as const, attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
    entries: [entry('DEBIT', debit), entry('CREDIT', credit)],
  }
  if (!existing) await client.createManualTransaction({ ...booking, id })
  // New entries always count at first; only an update can take them out of the month's cash flow.
  await client.updateTransaction({ ...booking, transactionId: id, calculationTarget: false })
  return true
}

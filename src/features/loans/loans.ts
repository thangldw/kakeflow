import { localize } from '../../i18n'
import type { AccountDto, ManualJournalEntryInputDto, PlatformClient, TransactionRowDto } from '../../platform/types'
import { ensureEquityAccount, dayBefore } from '../add-data/openingBalance'
import { sha256Text } from '../import/importService'
import { mentionsRakutenBank, rakutenLoan } from '../import/bankMovements'
import { tokyoDate } from '../simple/homeMath'
import { loadAllRows } from '../tidy/tidyMerchants'
import type { LoanHistory } from './loanHistory'
import { updateInputFromDetail } from '../transactions/ledgerEdits'

export type LoanClient = Pick<PlatformClient, 'listAccounts' | 'createAccount' | 'getTransactionDetail' | 'createManualTransaction' | 'updateTransaction'>

const loanId = async (kind: 'open' | 'cost', loan: string, month = ''): Promise<string> => `loan-${kind}-${(await sha256Text(`${loan}/${month}`)).slice(0, 40)}`
/** An account the app itself opened under the lender's name is not where the money came from. */
const lenderName = /楽天銀行|rakuten bank|ngân hàng rakuten/i

/** Finds the household's loan account or opens it. */
export async function ensureLoan(client: Pick<LoanClient, 'listAccounts' | 'createAccount'>, householdId: string): Promise<AccountDto> {
  const found = rakutenLoan(await client.listAccounts(householdId))
  if (found) return found
  await client.createAccount({ id: globalThis.crypto.randomUUID(), householdId, name: localize("楽天銀行ローン"), accountKind: 'LIABILITY', accountSubtype: 'OTHER', currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, visibility: 'SHARED' })
  const made = rakutenLoan(await client.listAccounts(householdId))
  if (!made) throw new Error('LOAN_ACCOUNT_MISSING')
  return made
}

const isOwnBank = (account: AccountDto | undefined) => account?.accountKind === 'ASSET' && account.accountSubtype === 'BANK' && !lenderName.test(account.name)

/** Bank lines that name the lender but are booked against something else. */
export function linesOutsideLoan(rows: readonly TransactionRowDto[], accounts: readonly AccountDto[]): readonly TransactionRowDto[] {
  const byId = new Map(accounts.map((account) => [account.id, account]))
  const loan = rakutenLoan(accounts)
  return rows.filter((row) => mentionsRakutenBank(row.payee ?? '') && ![row.debitAccountId, row.creditAccountId].includes(loan?.id ?? '')
    && [row.debitAccountId, row.creditAccountId].filter((id) => isOwnBank(byId.get(id ?? ''))).length === 1)
}

/** Moves booked lines to the loan. Money that arrived is borrowed, money that left is paid back; neither is income or spending. */
export async function moveToLoan(client: LoanClient, householdId: string, loan: AccountDto, lines: readonly TransactionRowDto[], accounts: readonly AccountDto[]): Promise<{ readonly moved: number; readonly skipped: number }> {
  const banks = new Set(accounts.filter(isOwnBank).map((account) => account.id))
  let moved = 0, skipped = 0
  for (const line of lines) {
    try {
      const detail = await client.getTransactionDetail(householdId, line.id)
      if (detail.entries.length !== 2 || detail.entries.filter((entry) => banks.has(entry.accountId)).length !== 1) throw new Error('SHAPE')
      const input = updateInputFromDetail(detail, { calculationTarget: false })
      await client.updateTransaction({ ...input, transactionType: 'TRANSFER', entries: input.entries.map((entry) => banks.has(entry.accountId) ? entry : { ...entry, accountId: loan.id }) })
      moved += 1
    } catch { skipped += 1 }
  }
  return { moved, skipped }
}

export interface LoanFigures { readonly owedJpy: number; readonly borrowedJpy: number; readonly repaidJpy: number; readonly costJpy: number }

/** What the ledger says about the loan up to a day, and what moved in that day's year. */
export function loanFigures(rows: readonly TransactionRowDto[], loan: string, today: string): LoanFigures {
  let owedJpy = 0, borrowedJpy = 0, repaidJpy = 0, costJpy = 0
  for (const row of rows) {
    if (row.occurredOn > today || row.debitAccountId === row.creditAccountId) continue
    const change = row.creditAccountId === loan ? row.amountJpy : row.debitAccountId === loan ? -row.amountJpy : 0
    owedJpy += change
    if (row.occurredOn.slice(0, 4) !== today.slice(0, 4)) continue
    if (row.transactionType === 'EXPENSE') costJpy += change
    else if (row.transactionType === 'TRANSFER' && change > 0) borrowedJpy += change
    else if (row.transactionType === 'TRANSFER') repaidJpy -= change
  }
  return { owedJpy, borrowedJpy, repaidJpy, costJpy }
}

export type OwedResult = 'OPENING' | 'COST' | 'UNCHANGED'

/**
 * Makes the ledger owe what the lender says today. The first time, the gap is what was owed before the first line. After
 * that the bank lines explain every loan and repayment, so what the debt grew by on its own is interest: spending, one
 * entry a month. A figure corrected within the month it was first given corrects the start instead.
 */
export async function settleOwed(client: LoanClient, householdId: string, loan: string, rows: readonly TransactionRowDto[], owedJpy: number, today: string): Promise<OwedResult> {
  const accounts = await client.listAccounts(householdId)
  const [openId, costId] = [await loanId('open', loan), await loanId('cost', loan, today.slice(0, 7))]
  const find = (id: string) => client.getTransactionDetail(householdId, id).catch(() => null)
  const [opening, cost] = [rows.some((row) => row.id === openId) ? await find(openId) : null, rows.some((row) => row.id === costId) ? await find(costId) : null]
  const gap = owedJpy - loanFigures(rows, loan, today).owedJpy
  const first = rows.filter((row) => row.id !== openId && row.transactionType === 'TRANSFER' && [row.debitAccountId, row.creditAccountId].includes(loan)).reduce((earliest, row) => row.occurredOn < earliest ? row.occurredOn : earliest, today)
  // Older statements came in later: what was owed before them is another figure.
  const start = !opening || opening.occurredOn >= first || tokyoDate(new Date(opening.createdAt)).slice(0, 7) === today.slice(0, 7)
  if (gap === 0 && opening && opening.occurredOn < first) return 'UNCHANGED'
  const target = start ? opening : cost
  const before = target?.entries.reduce((sum, entry) => entry.accountId !== loan ? sum : sum + (entry.side === 'CREDIT' ? entry.amountJpy : -entry.amountJpy), 0) ?? 0
  const amount = before + gap
  const equity = await ensureEquityAccount(client, householdId, accounts)
  const category = accounts.find((account) => account.id === `${householdId}-other-expense`) ?? accounts.find((account) => account.accountKind === 'EXPENSE')
  const isCost = !start && amount > 0 && category !== undefined
  const other = isCost ? category.id : equity
  // Nothing can be worth zero in the ledger: then an entry that moves nothing stays.
  const [debit, credit] = amount === 0 ? [equity, equity] : amount > 0 ? [other, loan] : [loan, other]
  const entry = (side: 'DEBIT' | 'CREDIT', accountId: string): ManualJournalEntryInputDto => ({ id: globalThis.crypto.randomUUID(), accountId, side, amountJpy: Math.abs(amount) || 1 })
  const booking = {
    householdId, occurredOn: start ? dayBefore(first) : today, postedOn: null, transactionType: isCost ? 'EXPENSE' as const : 'ADJUSTMENT' as const,
    payee: isCost ? localize("楽天銀行ローンの利息") : localize("ローン残高の調整"), description: null,
    attributionKind: 'HOUSEHOLD' as const, attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
    entries: [entry('DEBIT', debit), entry('CREDIT', credit)],
  }
  const id = start ? openId : costId
  if (!target) await client.createManualTransaction({ ...booking, id })
  // New entries always count at first; only an update can take them out of the month's figures.
  await client.updateTransaction({ ...booking, transactionId: id, calculationTarget: isCost })
  return start ? 'OPENING' : 'COST'
}

export interface LoanFileResult { readonly loan: string; readonly on: string; readonly owedJpy: number; readonly interestJpy: number }

/**
 * Makes the loan agree with the lender's own history: interest becomes spending in the month it was paid, and what is
 * left of the gap was owed before the first line. The bank's file brings the money itself, so the ledger can only be
 * compared up to the last day both know. Null when they share no day yet.
 */
export async function settleLoanHistory(client: LoanClient & Pick<PlatformClient, 'queryTransactions'>, householdId: string, history: LoanHistory): Promise<LoanFileResult | null> {
  const load = () => loadAllRows(client.queryTransactions, householdId)
  let [rows, accounts] = await Promise.all([load(), client.listAccounts(householdId)])
  const banks = new Set(accounts.filter(isOwnBank).map((account) => account.id))
  const keyOf = (on: string, borrowed: boolean, amount: number) => `${on}/${borrowed}/${amount}`
  const known = rakutenLoan(accounts)
  const outside = linesOutsideLoan(rows, accounts)
  const count = (list: readonly string[]) => list.reduce((map, key) => map.set(key, (map.get(key) ?? 0) + 1), new Map<string, number>())
  const booked = count([...outside, ...rows.filter((row) => known && row.transactionType === 'TRANSFER' && (row.debitAccountId === known.id || row.creditAccountId === known.id))]
    .map((row) => keyOf(row.occurredOn, banks.has(row.debitAccountId ?? ''), row.amountJpy)))
  const days = [...new Set(history.moves.map((move) => move.on))]
  const agrees = (day: string) => [...count(history.moves.filter((move) => move.on === day).map((move) => keyOf(day, move.borrowed, move.amountJpy)))].every(([key, times]) => (booked.get(key) ?? 0) >= times)
  const until = days.filter(agrees).at(-1)
  if (!until) return null

  // The history proves which lines were the loan, even when they were taken for something else.
  const account = await ensureLoan(client, householdId)
  const loan = account.id
  const proven = new Set(history.moves.map((move) => keyOf(move.on, move.borrowed, move.amountJpy)))
  const mine = outside.filter((row) => proven.has(keyOf(row.occurredOn, banks.has(row.debitAccountId ?? ''), row.amountJpy)))
  if (mine.length > 0) {
    const { skipped } = await moveToLoan(client, householdId, account, mine, accounts)
    if (skipped > 0) throw new Error('LOAN_LINES_LOCKED')
  }
  accounts = await client.listAccounts(householdId)

  const moves = history.moves.filter((move) => move.on <= until)
  const months = new Map<string, { on: string; interestJpy: number }>()
  for (const move of moves) if (move.interestJpy > 0) months.set(move.on.slice(0, 7), { on: move.on, interestJpy: (months.get(move.on.slice(0, 7))?.interestJpy ?? 0) + move.interestJpy })
  const category = accounts.find((account) => account.id === `${householdId}-other-expense`) ?? accounts.find((account) => account.accountKind === 'EXPENSE')
  if (!category) throw new Error('CATEGORY_MISSING')
  const expenses = new Set(accounts.filter((account) => account.accountKind === 'EXPENSE').map((account) => account.id))
  const book = async (id: string, there: boolean, occurredOn: string, payee: string, spending: boolean, debit: string, credit: string, amountJpy: number) => {
    const booking = {
      householdId, occurredOn, postedOn: null, transactionType: spending ? 'EXPENSE' as const : 'ADJUSTMENT' as const, payee, description: null,
      attributionKind: 'HOUSEHOLD' as const, attributedMemberId: null, audienceVisibility: 'SHARED' as const, audienceMemberId: null,
      entries: [{ id: globalThis.crypto.randomUUID(), accountId: debit, side: 'DEBIT' as const, amountJpy }, { id: globalThis.crypto.randomUUID(), accountId: credit, side: 'CREDIT' as const, amountJpy }],
    }
    if (!there) await client.createManualTransaction({ ...booking, id })
    await client.updateTransaction({ ...booking, transactionId: id, calculationTarget: spending })
  }
  for (const [month, { on, interestJpy }] of months) {
    const id = await loanId('cost', loan, month)
    const old = rows.some((row) => row.id === id) ? await client.getTransactionDetail(householdId, id) : null
    const before = old?.entries.reduce((sum, entry) => entry.accountId === loan && entry.side === 'CREDIT' ? sum + entry.amountJpy : sum, 0) ?? 0
    // The list holds 50 lines, so its first month may be cut off: an earlier file knew more of it.
    const partly = month === history.from.slice(0, 7) && before > interestJpy
    if (partly || (before === interestJpy && old?.occurredOn === on)) continue
    // The category may have been changed by hand.
    const chosen = old?.entries.find((entry) => entry.side === 'DEBIT' && expenses.has(entry.accountId))?.accountId
    await book(id, old !== null, on, localize("楽天銀行ローンの利息"), true, chosen ?? category.id, loan, interestJpy)
  }

  rows = await load()
  const openId = await loanId('open', loan)
  const opening = rows.find((row) => row.id === openId)
  const held = opening && opening.debitAccountId !== opening.creditAccountId ? (opening.creditAccountId === loan ? opening.amountJpy : -opening.amountJpy) : 0
  const others = rows.filter((row) => row.id !== openId)
  const owedJpy = moves.at(-1)!.balanceJpy
  const start = owedJpy - loanFigures(others, loan, until).owedJpy
  const first = others.filter((row) => row.debitAccountId === loan || row.creditAccountId === loan).reduce((earliest, row) => row.occurredOn < earliest ? row.occurredOn : earliest, until)
  if (opening ? held !== start || opening.occurredOn !== dayBefore(first) : start !== 0) {
    const equity = await ensureEquityAccount(client, householdId, accounts)
    // Nothing can be worth zero in the ledger: then an entry that moves nothing stays.
    await book(openId, opening !== undefined, dayBefore(first), localize("ローン残高の調整"), false, start > 0 ? equity : start < 0 ? loan : equity, start > 0 ? loan : equity, Math.abs(start) || 1)
  }
  return { loan, on: until, owedJpy, interestJpy: [...months.values()].reduce((sum, item) => sum + item.interestJpy, 0) }
}

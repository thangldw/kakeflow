import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, CreateManualTransactionInputDto, TransactionRowDto, UpdatePostedTransactionInputDto } from '../../platform/types'
import { markRakutenMoney, ownMoneyQuestion } from '../add-data/ownMoney'
import { suggestedPosting } from '../import/postingDecisions'
import { LoanCard } from './LoanCard'
import { ensureLoan, linesOutsideLoan, loanFigures, moveToLoan, settleOwed, type LoanClient } from './loans'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
type Entry = { id: string; accountId: string; side: 'DEBIT' | 'CREDIT'; amountJpy: number }
interface Booked { occurredOn: string; transactionType: string; payee: string | null; description: string | null; calculationTarget: boolean; createdAt: string; entries: readonly Entry[] }

/** A ledger that keeps the rules of the real one: balanced, above zero, ids of at most 64 characters. */
function ledger() {
  const accounts = [account('bank', '銀行', 'ASSET', 'BANK'), account('broker', '楽天証券', 'ASSET', 'SECURITIES'), account('h-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('h-income', '収入', 'INCOME', 'OTHER')]
  const books = new Map<string, Booked>()
  let now = '2026-12-25T03:00:00.000Z'
  const check = (id: string, entries: readonly Entry[]) => {
    const total = (side: string) => entries.filter((entry) => entry.side === side).reduce((sum, entry) => sum + entry.amountJpy, 0)
    if (!/^[\w-]{1,64}$/.test(id) || total('DEBIT') !== total('CREDIT') || entries.some((entry) => entry.amountJpy <= 0 || !accounts.some((item) => item.id === entry.accountId))) throw new Error('refused')
  }
  const row = ([id, item]: [string, Booked]) => ({ id, ...item, amountJpy: item.entries[0].amountJpy, debitAccountId: item.entries.find((entry) => entry.side === 'DEBIT')!.accountId, creditAccountId: item.entries.find((entry) => entry.side === 'CREDIT')!.accountId }) as never as TransactionRowDto
  const rows = () => [...books].map(row)
  const client = {
    listAccounts: async () => [...accounts],
    createAccount: async (input: AccountDto) => { check(input.id, []); accounts.push(input) },
    getTransactionDetail: async (householdId: string, id: string) => {
      const found = books.get(id); if (!found) throw new Error('missing')
      return { id, householdId, postedOn: null, attributionKind: 'HOUSEHOLD', attributedMemberId: null, audienceVisibility: 'SHARED', audienceMemberId: null, ...found, entries: found.entries.map((entry) => { const own = accounts.find((item) => item.id === entry.accountId)!; return { ...entry, accountName: own.name, accountKind: own.accountKind } }) }
    },
    createManualTransaction: async ({ id, ...input }: CreateManualTransactionInputDto) => { check(id, input.entries); if (books.has(id)) throw new Error('taken'); books.set(id, { ...input, calculationTarget: true, createdAt: now }) },
    updateTransaction: async ({ transactionId, ...input }: UpdatePostedTransactionInputDto) => { check(transactionId, input.entries); books.set(transactionId, { ...input, createdAt: books.get(transactionId)!.createdAt }) },
    queryTransactions: async () => ({ items: rows(), page: 1, pageSize: 200, totalItems: books.size, totalPages: 1 }),
  }
  const line = (id: string, occurredOn: string, payee: string, bankChange: number, other = 'broker', transactionType = 'TRANSFER') => {
    const [debit, credit] = bankChange > 0 ? ['bank', other] : [other, 'bank']
    books.set(id, { occurredOn, transactionType, payee, description: '振込1', calculationTarget: transactionType !== 'TRANSFER', createdAt: now, entries: [{ id: `${id}d`, accountId: debit, side: 'DEBIT', amountJpy: Math.abs(bankChange) }, { id: `${id}c`, accountId: credit, side: 'CREDIT', amountJpy: Math.abs(bankChange) }] })
  }
  const balance = (id: string) => [...books.values()].flatMap((item) => item.entries).filter((entry) => entry.accountId === id).reduce((sum, entry) => sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0)
  return { client: client as never as LoanClient & { queryTransactions: never }, accounts, books, rows, line, balance, at: (date: string) => { now = `${date}T03:00:00.000Z` } }
}
const securities = { listSnapshots: async () => [], queryHistory: async () => ({ events: [], totalsByCurrency: [] }) }
let own = ledger()
beforeEach(() => {
  own = ledger(); globalThis.localStorage.clear()
  own.line('in', '2026-03-23', 'ラクテンギンコウ', 1_000_000)
  own.line('out', '2026-04-08', 'ラクテンギンコウカブシキカ', -300_000)
  own.line('monthly', '2026-05-01', 'MHF)ラクテンギンコ', -40_000, 'h-other-expense', 'EXPENSE')
  own.line('sec', '2026-03-24', 'ラクテンシヨウケン(カ', -900_000)
  own.line('shop', '2026-03-25', 'テスト', -500, 'h-other-expense', 'EXPENSE')
})
const convert = async () => {
  const lines = linesOutsideLoan(own.rows(), own.accounts)
  const loan = await ensureLoan(own.client, 'h')
  return { loan: loan.id, result: await moveToLoan(own.client, 'h', loan, lines, own.accounts) }
}
const settle = (loan: string, owed: number, today: string) => { own.at(today); return settleOwed(own.client, 'h', loan, own.rows(), owed, today) }

describe('money borrowed from Rakuten Bank', () => {
  it('moves the lines that name the bank to a debt, leaves the securities account alone and does not touch the bank', async () => {
    const bank = own.balance('bank')
    const { loan, result } = await convert()
    expect(result).toEqual({ moved: 3, skipped: 0 })
    expect(own.balance(loan)).toBe(-660_000)
    expect(own.balance('broker')).toBe(900_000)
    expect(own.balance('bank')).toBe(bank)
    expect(own.books.get('monthly')).toMatchObject({ transactionType: 'TRANSFER', calculationTarget: false })
    expect(own.books.get('shop')).toMatchObject({ transactionType: 'EXPENSE' })
    expect(linesOutsideLoan(own.rows(), own.accounts)).toEqual([])
    expect((await ensureLoan(own.client, 'h')).id).toBe(loan)
    expect(loanFigures(own.rows(), loan, '2026-12-25')).toEqual({ owedJpy: 660_000, borrowedJpy: 1_000_000, repaidJpy: 340_000, costJpy: 0 })
  })
  it('takes the first gap for what was owed before, and later growth for interest, once a month', async () => {
    const { loan } = await convert()
    expect(await settle(loan, 800_000, '2026-12-25')).toBe('OPENING')
    const opening = own.rows().find((row) => row.transactionType === 'ADJUSTMENT')!
    expect(opening).toMatchObject({ occurredOn: '2026-03-22', calculationTarget: false, amountJpy: 140_000 })
    // Mistyped: put right the same month, it is still the start.
    expect(await settle(loan, 810_000, '2026-12-28')).toBe('OPENING')
    expect(await settle(loan, 810_000, '2026-12-28')).toBe('UNCHANGED')
    expect(await settle(loan, 815_000, '2027-01-10')).toBe('COST')
    expect(await settle(loan, 816_000, '2027-01-20')).toBe('COST')
    expect(own.rows().filter((row) => row.id.startsWith('loan-cost-'))).toEqual([expect.objectContaining({ transactionType: 'EXPENSE', amountJpy: 6_000, calculationTarget: true })])
    expect(own.balance(loan)).toBe(-816_000)
    // Less than the ledger says is no negative interest.
    expect(await settle(loan, 800_000, '2027-01-21')).toBe('COST')
    expect(own.balance(loan)).toBe(-800_000)
    expect(own.rows().find((row) => row.id.startsWith('loan-cost-'))).toMatchObject({ transactionType: 'ADJUSTMENT', calculationTarget: false })
    expect(await settle(loan, 0, '2027-02-01')).toBe('COST')
    expect(own.balance(loan)).toBe(0)
  })
  it('puts the start right when older statements arrive later', async () => {
    const { loan } = await convert()
    await settle(loan, 800_000, '2026-12-25')
    own.line('older', '2025-06-01', 'ラクテンギンコウ', 100_000, loan)
    expect(await settle(loan, 800_000, '2027-02-01')).toBe('OPENING')
    expect(own.rows().find((row) => row.id.startsWith('loan-open-'))).toMatchObject({ occurredOn: '2025-05-31', amountJpy: 40_000 })
    expect(own.balance(loan)).toBe(-800_000)
  })
  it('books the next statement against the loan without asking again', async () => {
    await convert()
    const candidate = { id: 'n', accountId: 'bank', merchantRaw: 'ラクテンギンコウ', descriptionRaw: '振込1', direction: 'IN', amountJpy: 5000, occurredOn: '2027-01-05', calculationTarget: true, duplicateMatch: null }
    expect(ownMoneyQuestion([candidate as never], own.accounts, new Set())).toBeNull()
    const [marked] = markRakutenMoney([candidate as never], own.accounts, {})
    expect(marked).toMatchObject({ suggestedTransactionType: 'TRANSFER', calculationTarget: false })
    const loan = (await ensureLoan(own.client, 'h')).id
    expect(suggestedPosting(marked as never, own.accounts, 'h').entries.map((entry) => entry.accountId)).toEqual(['bank', loan])
  })
})

describe('LoanCard', () => {
  it('turns the lines into a loan and matches what is owed', async () => {
    const onChanged = vi.fn()
    render(<LoanCard householdId="h" client={own.client} securities={securities} revision={0} onChanged={onChanged} />)
    fireEvent.click(await screen.findByRole('button', { name: 'ローンの借入と返済' }))
    expect(await screen.findByText(/残り ¥660,000/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('ローンに移した取引: 3')
    const save = screen.getByRole('button', { name: '残高を合わせる' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: '今の借入残高' }), { target: { value: '800,000' } })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    expect(await screen.findByText(/残り ¥800,000/)).toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(2)
  })
  it('stays away when no line names the bank', async () => {
    for (const id of ['in', 'out', 'monthly']) own.books.delete(id)
    const { container } = render(<LoanCard householdId="h" client={own.client} securities={securities} revision={0} onChanged={vi.fn()} />)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(container).toBeEmptyDOMElement()
  })
})

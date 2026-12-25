import { beforeEach, describe, expect, it } from 'vitest'
import type { AccountDto, CreateManualTransactionInputDto, StartImportDto, UpdatePostedTransactionInputDto } from '../../platform/types'
import { previewImportFiles } from '../import/importService'
import { addFile, type AddFileContext } from './addData'
import { settleOpeningBalance, statementBalance } from './openingBalance'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
type Posting = Omit<CreateManualTransactionInputDto, 'id'> & { calculationTarget: boolean }

/** A ledger that adds up like the real one. */
function ledger() {
  const accounts = [account('bank', '三菱UFJ銀行', 'ASSET', 'BANK'), account('h-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('h-income', '収入', 'INCOME', 'OTHER')]
  const postings = new Map<string, Posting>()
  const lines: { on: string; delta: number }[] = []
  const balance = (asOf: string) => lines.filter((line) => line.on <= asOf).reduce((sum, line) => sum + line.delta, 0)
    + [...postings.values()].filter((item) => item.occurredOn <= asOf).flatMap((item) => item.entries).filter((entry) => entry.accountId === 'bank').reduce((sum, entry) => sum + (entry.side === 'DEBIT' ? entry.amountJpy : -entry.amountJpy), 0)
  const client = {
    listAccounts: async () => [...accounts], createAccount: async (input: AccountDto) => { accounts.push(input) }, listClassificationRules: async () => [],
    queryAccountLedgerBalances: async (_: string, asOf: string) => [{ accountId: 'bank', name: '', subtype: 'BANK', balanceJpy: balance(asOf) }],
    getTransactionDetail: async (_: string, id: string) => { const found = postings.get(id); if (!found) throw new Error('missing'); return { id, ...found } },
    createManualTransaction: async ({ id, ...input }: CreateManualTransactionInputDto) => { if (postings.has(id)) throw new Error('taken'); postings.set(id, { ...input, calculationTarget: true }) },
    updateTransaction: async ({ transactionId, ...input }: UpdatePostedTransactionInputDto) => { postings.set(transactionId, input) },
    startImport: async (input: StartImportDto) => { input.candidates.forEach((item) => lines.push({ on: item.occurredOn, delta: item.direction === 'IN' ? item.amountJpy : -item.amountJpy })); return { runId: 'run', status: 'REVIEW_REQUIRED', reusedExisting: false } },
    previewImport: async () => ({ candidates: [], expectedConnectorBinding: null }), commitImport: async () => ({ postedCount: 1 }), rollbackImport: async () => undefined,
  }
  return { client: client as never as AddFileContext['client'], accounts, postings, lines, balance }
}

let books = ledger()
beforeEach(() => { books = ledger() })
const HEAD = '日付,摘要,摘要内容,支払い金額,預かり金額,差引残高,メモ,未資金化区分,入払区分'
const OLDER = [HEAD, '2026/1/5,給料,,,"300,000","500,000",,,振替入金', '2026/1/9,電気,テスト,"10,000",,"490,000",,,振替支払い'].join('\n')
const NEWER = [HEAD, '2026/2/2,電気,テスト,"20,000",,"470,000",,,振替支払い', '2026/2/5,給料,,,"300,000","770,000",,,振替入金'].join('\n')
const add = async (text: string) => {
  const [file] = await previewImportFiles([new File([text], 'bank.csv', { type: 'text/csv' })])
  return addFile(file, { householdId: 'h', history: [], remembered: {}, remember: () => undefined, pdf: {} as never, client: books.client })
}
const only = () => { expect(books.postings.size).toBe(1); return [...books.postings.values()][0] }

describe('opening balance of a bank account', () => {
  it.each([['older first', [OLDER, NEWER]], ['newer first', [NEWER, OLDER]]])('ends where the bank ends, %s, with one entry', async (_, files) => {
    for (const file of files) await add(file)
    expect(books.balance('2026-12-31')).toBe(770000)
    expect(only()).toMatchObject({ occurredOn: '2026-01-04', transactionType: 'ADJUSTMENT', calculationTarget: false })
    expect(only().entries.map((entry) => entry.amountJpy)).toEqual([200000, 200000])
    expect(books.accounts.filter((item) => item.accountKind === 'EQUITY')).toHaveLength(1)
  })
  it('tells the balance, and leaves an account that already agrees alone', async () => {
    expect(await add(OLDER)).toMatchObject({ kind: 'ADDED', balance: { on: '2026-01-09', amountJpy: 490000 } })
    const statement = { from: '2026-01-05', to: '2026-01-09', closingJpy: 490000 }
    expect(await settleOpeningBalance(books.client, 'h', 'bank', statement, books.accounts)).toBe(false)
  })
  it('counts what other files already moved in or out before the first line', async () => {
    books.lines.push({ on: '2025-12-20', delta: -5000 })
    await add(OLDER)
    expect(books.balance('2026-01-09')).toBe(490000)
  })
  it('handles an overdraft, and an account that turns out to start empty', async () => {
    const settle = (from: string, closingJpy: number) => settleOpeningBalance(books.client, 'h', 'bank', { from, to: '2026-03-31', closingJpy }, books.accounts)
    await settle('2026-03-01', -8000)
    expect(books.balance('2026-03-31')).toBe(-8000)
    books.lines.push({ on: '2026-02-01', delta: -8000 })
    expect(await settle('2026-01-01', -8000)).toBe(true)
    expect(books.balance('2026-03-31')).toBe(-8000)
    expect(only().occurredOn).toBe('2025-12-31')
  })
  it('finishes an entry that was left counting as cash flow', async () => {
    const statement = { from: '2026-01-05', to: '2026-01-09', closingJpy: 7000 }
    const update = books.client.updateTransaction
    Object.assign(books.client, { updateTransaction: async () => { throw new Error('no') } })
    await expect(settleOpeningBalance(books.client, 'h', 'bank', statement, books.accounts)).rejects.toThrow()
    Object.assign(books.client, { updateTransaction: update })
    await settleOpeningBalance(books.client, 'h', 'bank', statement, books.accounts)
    expect(only().calculationTarget).toBe(false)
    expect(books.balance('2026-01-09')).toBe(7000)
  })
  it('still books the lines when the balance cannot be settled', async () => {
    Object.assign(books.client, { queryAccountLedgerBalances: async () => { throw new Error('no') } })
    const outcome = await add(OLDER)
    expect(outcome).toMatchObject({ kind: 'ADDED' })
    expect(outcome).not.toHaveProperty('balance')
  })
})

describe('statementBalance', () => {
  const line = (transactionDate: string, change: number, balance: number | null) => ({ kind: 'bank-transaction', transactionDate, incomingAmount: change > 0 ? change : null, outgoingAmount: change < 0 ? -change : null, balance }) as never
  it('reads both orders and refuses what does not add up', () => {
    const a = line('2026-01-01', 100, 300), b = line('2026-01-01', -50, 250), c = line('2026-01-02', 10, 260)
    const expected = { from: '2026-01-01', to: '2026-01-02', closingJpy: 260 }
    expect(statementBalance([a, b, c])).toEqual(expected)
    expect(statementBalance([c, b, a])).toEqual(expected)
    expect(statementBalance([a, c])).toBeNull()
    expect(statementBalance([a, line('2026-01-03', 5, null)])).toBeNull()
    expect(statementBalance([])).toBeNull()
  })
})

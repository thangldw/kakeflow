import { beforeEach, describe, expect, it } from 'vitest'
import type { AccountDto, CreateManualTransactionInputDto, TransactionRowDto, UpdatePostedTransactionInputDto } from '../../platform/types'
import { parseLoanHistory } from './loanHistory'
import { loanFigures, settleLoanHistory } from './loans'

/** Newest first, as the bank's page lists it, with the icons a browser leaves between the rows. */
const page = (rows: readonly string[]) => ({ text: `■取引履歴照会\n契約日 2025年1月1日\nお借入利率 5.50 %\n詳細取引区分取引日取引金額 残\n高 次回支払日\n${rows.map((row) => `\uFFFC\n${row}`).join('\n')}\nCopyright Rakuten Bank, Ltd.` })
const ROWS = [
  '入金 2026/06/01 40,000円 662,800円 2026/07/01',
  '入金 2026/05/20 100,000円 701,000円 2026/06/01',
  '利率変更 2026/05/10 0円 800,000円 2026/06/01',
  '預り金返却 2026/05/06 -5,000円 800,000円',
  '入金 2026/05/01 206,500円 800,000円 2026/06/01',
  '貸付 2026/04/20 1,000,000円 1,000,000円 2026/05/01',
  '入金 2026/04/02 50,300円 0円',
]

type Entry = { id: string; accountId: string; side: 'DEBIT' | 'CREDIT'; amountJpy: number }
type Booked = { occurredOn: string; transactionType: string; payee: string | null; calculationTarget: boolean; entries: readonly Entry[] }
const account = (id: string, name: string, accountKind: string, accountSubtype: string) => ({ id, name, accountKind, accountSubtype }) as unknown as AccountDto

function ledger() {
  const accounts = [account('bank', '銀行', 'ASSET', 'BANK'), account('h-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('home', '住居', 'EXPENSE', 'OTHER')]
  const books = new Map<string, Booked>()
  let writes = 0
  const put = (id: string, item: Booked) => {
    const total = (side: string) => item.entries.filter((entry) => entry.side === side).reduce((sum, entry) => sum + entry.amountJpy, 0)
    if (!/^[\w-]{1,64}$/.test(id) || total('DEBIT') !== total('CREDIT') || item.entries.some((entry) => entry.amountJpy <= 0 || !accounts.some((own) => own.id === entry.accountId))) throw new Error('refused')
    writes += 1; books.set(id, item)
  }
  const rows = () => [...books].map(([id, item]) => ({ id, ...item, amountJpy: item.entries[0].amountJpy, debitAccountId: item.entries.find((entry) => entry.side === 'DEBIT')!.accountId, creditAccountId: item.entries.find((entry) => entry.side === 'CREDIT')!.accountId }) as unknown as TransactionRowDto)
  const client = {
    listAccounts: async () => [...accounts],
    createAccount: async (input: AccountDto) => { accounts.push(input) },
    getTransactionDetail: async (_household: string, id: string) => ({ id, ...books.get(id)! }),
    createManualTransaction: async ({ id, ...input }: CreateManualTransactionInputDto) => { if (books.has(id)) throw new Error('taken'); put(id, { ...input, calculationTarget: true }) },
    updateTransaction: async ({ transactionId, ...input }: UpdatePostedTransactionInputDto) => put(transactionId, input),
    queryTransactions: async () => ({ items: rows(), page: 1, totalPages: 1 }),
  }
  const line = (occurredOn: string, change: number) => put(`l${books.size}`, { occurredOn, transactionType: change > 0 ? 'INCOME' : 'EXPENSE', payee: 'ラクテンギンコウ', calculationTarget: true, entries: [
    { id: 'd', accountId: change > 0 ? 'bank' : 'h-other-expense', side: 'DEBIT', amountJpy: Math.abs(change) }, { id: 'c', accountId: change > 0 ? 'h-other-expense' : 'bank', side: 'CREDIT', amountJpy: Math.abs(change) }] })
  return { client: client as never as Parameters<typeof settleLoanHistory>[0], books, rows, line, writes: () => writes }
}

describe('parseLoanHistory', () => {
  it('finds the interest in each repayment, leaving out what was sent back', () => {
    const history = parseLoanHistory(page(ROWS))!
    expect(history.from).toBe('2026-04-02')
    expect(history.moves.map((move) => [move.on, move.borrowed, move.interestJpy])).toEqual([
      ['2026-04-02', false, 0], ['2026-04-20', true, 0], ['2026-05-01', false, 1500], ['2026-05-06', true, 0], ['2026-05-20', false, 1000], ['2026-06-01', false, 1800],
    ])
  })
  it('reads numbers that the PDF reader broke apart', () => {
    const broken = page(ROWS.map((row) => row.replace('05/01', '05/0 1').replace('662,800円', '662,8 00 円').replace('入金', '⼊⾦')))
    expect(parseLoanHistory(broken)).toEqual(parseLoanHistory(page(ROWS)))
  })
  it('refuses other documents and balances that do not follow from each other', () => {
    expect(parseLoanHistory({ text: '楽天カード ご利用代金請求明細書' })).toBeNull()
    expect(parseLoanHistory(page([]))).toBeNull()
    expect(parseLoanHistory(page(ROWS.filter((row) => !row.startsWith('貸付'))))).toBeNull()
    expect(parseLoanHistory(page([...ROWS].reverse()))).toBeNull()
  })
  it('reads the regions when the plain text has no rows', () => {
    expect(parseLoanHistory({ text: '', regions: page(ROWS).text.split('\n').map((text) => ({ text })) as never })?.moves).toHaveLength(6)
  })
})

describe('settleLoanHistory', () => {
  let own = ledger()
  const history = parseLoanHistory(page(ROWS))!
  beforeEach(() => {
    own = ledger()
    for (const [on, change] of [['2026-03-02', -10_000], ['2026-04-02', -50_300], ['2026-04-20', 1_000_000], ['2026-05-01', -206_500], ['2026-05-06', 5_000], ['2026-05-20', -100_000], ['2026-06-01', -40_000]] as const) own.line(on, change)
  })
  const costs = () => own.rows().filter((row) => row.id.startsWith('loan-cost-')).map((row) => [row.occurredOn, row.amountJpy, row.transactionType, row.calculationTarget])
  const owed = (loan: string, on = '2026-12-31') => loanFigures(own.rows(), loan, on).owedJpy

  it('makes the debt the lender\'s own figure, with interest as spending by month and the rest as owed before', async () => {
    const result = (await settleLoanHistory(own.client, 'h', history))!
    expect(result).toMatchObject({ on: '2026-06-01', owedJpy: 662_800, interestJpy: 4_300 })
    expect(owed(result.loan, '2026-05-20')).toBe(701_000)
    expect(costs()).toEqual([['2026-05-20', 2_500, 'EXPENSE', true], ['2026-06-01', 1_800, 'EXPENSE', true]])
    // The line of March is older than the history and stays a question for the user.
    expect(own.rows().find((row) => row.transactionType === 'ADJUSTMENT')).toMatchObject({ occurredOn: '2026-04-01', amountJpy: 50_300, calculationTarget: false })
    expect(owed(result.loan)).toBe(662_800)
  })
  it('writes nothing the second time and keeps a category chosen by hand', async () => {
    const { loan } = (await settleLoanHistory(own.client, 'h', history))!
    const [id, cost] = [...own.books].find(([key]) => key.startsWith('loan-cost-'))!
    own.books.set(id, { ...cost, occurredOn: '2026-05-19', entries: cost.entries.map((entry) => entry.side === 'DEBIT' ? { ...entry, accountId: 'home' } : entry) })
    await settleLoanHistory(own.client, 'h', history)
    expect(own.books.get(id)).toMatchObject({ occurredOn: '2026-05-20', entries: [{ accountId: 'home' }, { accountId: loan }] })
    const writes = own.writes()
    await settleLoanHistory(own.client, 'h', history)
    expect(own.writes()).toBe(writes)
  })
  it('stops at the last day the bank file knows, and does nothing without one', async () => {
    own.books.delete('l6')
    expect(await settleLoanHistory(own.client, 'h', history)).toMatchObject({ on: '2026-05-20', owedJpy: 701_000, interestJpy: 2_500 })
    const empty = ledger()
    expect(await settleLoanHistory(empty.client, 'h', history)).toBeNull()
    expect(empty.writes()).toBe(0)
  })
  it('keeps what an earlier file knew about a month the next one cuts off', async () => {
    await settleLoanHistory(own.client, 'h', history)
    const { loan } = (await settleLoanHistory(own.client, 'h', parseLoanHistory(page(ROWS.slice(0, 2)))!))!
    expect(costs()).toEqual([['2026-05-20', 2_500, 'EXPENSE', true], ['2026-06-01', 1_800, 'EXPENSE', true]])
    expect(owed(loan)).toBe(662_800)
  })
})

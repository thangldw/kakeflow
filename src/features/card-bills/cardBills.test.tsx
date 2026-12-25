import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, CardSettlementDto, CreateManualTransactionInputDto, TransactionPageRequestDto, UpdatePostedTransactionInputDto } from '../../platform/types'
import { paidBills, settleCardDebt, type CardBillsClient } from './cardBills'
import { PaidBillsOffer } from './PaidBillsOffer'

type Entry = { id: string; accountId: string; side: 'DEBIT' | 'CREDIT'; amountJpy: number }
interface Booked { occurredOn: string; transactionType: string; payee: string | null; calculationTarget: boolean; entries: readonly Entry[] }
const account = (id: string, name: string, accountKind: string, accountSubtype: string) => ({ id, name, accountKind, accountSubtype }) as unknown as AccountDto
const payment = (id: string, amount: number, on: string) => ({ paymentId: `p-${id}`, bankTransactionId: id, paymentAmountJpy: amount, paymentOn: on, matchScoreBps: 8000 })
const statement = (id: string, cardAccountId: string, periodEnd: string, amount: number, eligible: ReturnType<typeof payment>[] = []) => ({
  id, cardAccountId, cardName: cardAccountId, periodStart: periodEnd, periodEnd, statementAmountJpy: amount, paidAmountJpy: 0, outstandingAmountJpy: amount, payments: [], eligiblePayments: eligible,
}) as unknown as CardSettlementDto

function ledger(cardName: string) {
  const accounts = [account('bank', '銀行', 'ASSET', 'BANK'), account('card', cardName, 'LIABILITY', 'CREDIT_CARD'), account('food', '食費', 'EXPENSE', 'OTHER')]
  const books = new Map<string, Booked>()
  let settlements: CardSettlementDto[] = []
  const check = (id: string, input: { entries: readonly Entry[] }) => {
    const total = (side: string) => input.entries.filter((entry) => entry.side === side).reduce((sum, entry) => sum + entry.amountJpy, 0)
    if (!/^[\w-]{1,64}$/.test(id) || total('DEBIT') !== total('CREDIT') || input.entries.some((entry) => entry.amountJpy <= 0)) throw new Error('refused')
  }
  const client = {
    listAccounts: async () => accounts,
    createAccount: async (input: AccountDto) => { accounts.push(input) },
    queryTransactions: async ({ accountingBasis }: TransactionPageRequestDto) => ({ totalPages: 1, items: [...books].filter(([, item]) => item.transactionType !== (accountingBasis === 'CASH' ? 'CARD_PURCHASE' : 'CARD_PAYMENT')).map(([id, item]) => ({
      id, ...item, amountJpy: item.entries[0].amountJpy, debitAccountId: item.entries[0].accountId, creditAccountId: item.entries[1].accountId })) }),
    getTransactionDetail: async (_household: string, id: string) => ({ id, ...books.get(id)! }),
    createManualTransaction: vi.fn(async ({ id, ...input }: CreateManualTransactionInputDto) => { check(id, input); books.set(id, { ...input, calculationTarget: true }) }),
    updateTransaction: vi.fn(async ({ transactionId, ...input }: UpdatePostedTransactionInputDto) => { check(transactionId, input); books.set(transactionId, input) }),
    listCardSettlements: async () => settlements,
    confirmCardPaymentLink: vi.fn(async () => settlements[0]),
  }
  const line = (id: string, occurredOn: string, debit: string, credit: string, amountJpy: number, transactionType: string, payee = 'テスト') =>
    books.set(id, { occurredOn, transactionType, payee, calculationTarget: true, entries: [{ id: `${id}d`, accountId: debit, side: 'DEBIT', amountJpy }, { id: `${id}c`, accountId: credit, side: 'CREDIT', amountJpy }] })
  return {
    client: client as unknown as CardBillsClient, spies: client, books,
    buy: (id: string, on: string, amount: number) => line(id, on, 'food', 'card', amount, 'CARD_PURCHASE'),
    refund: (id: string, on: string, amount: number) => line(id, on, 'card', 'food', amount, 'REFUND'),
    pay: (id: string, on: string, amount: number, payee = 'テストカ-ド') => line(id, on, 'card', 'bank', amount, 'CARD_PAYMENT', payee),
    bills: (next: CardSettlementDto[]) => { settlements = next },
    owed: () => [...books.values()].flatMap((item) => item.entries).filter((entry) => entry.accountId === 'card').reduce((sum, entry) => sum + (entry.side === 'CREDIT' ? entry.amountJpy : -entry.amountJpy), 0),
    adjustments: () => [...books.values()].filter((item) => item.transactionType === 'ADJUSTMENT'),
  }
}

describe('what a card still owes', () => {
  let own = ledger('楽天カード')
  beforeEach(() => {
    own = ledger('楽天カード')
    own.buy('old', '2025-10-05', 9000)
    own.buy('dec', '2025-12-10', 3000)
    own.buy('jan', '2026-01-08', 500)
    own.refund('back', '2026-01-09', 100)
    // Points lowered the bill, so it is not kept as a bill.
    own.pay('b1', '2026-01-27', 2900)
  })

  it('counts only purchases since the billed month, with bills before the first bank line and points as one adjustment', async () => {
    expect(await settleCardDebt(own.client, 'h')).toBe(true)
    expect(own.owed()).toBe(400)
    expect(own.adjustments()).toMatchObject([{ occurredOn: '2025-12-31', calculationTarget: false }])
  })

  it('changes nothing the second time, and works it out again after a new bill or an older bank file', async () => {
    await settleCardDebt(own.client, 'h')
    own.spies.updateTransaction.mockClear()
    expect(await settleCardDebt(own.client, 'h')).toBe(false)
    expect(own.spies.updateTransaction).not.toHaveBeenCalled()
    own.buy('feb', '2026-02-03', 700)
    own.pay('b2', '2026-02-27', 390)
    own.pay('b0', '2025-11-27', 9000)
    expect(await settleCardDebt(own.client, 'h')).toBe(true)
    expect(own.owed()).toBe(700)
    expect(own.adjustments()).toMatchObject([{ occurredOn: '2025-10-31' }])
  })

  it('takes the period from the bill for other cards, and leaves a card alone when the books do not say', async () => {
    const other = ledger('テストカード')
    other.buy('a', '2025-10-01', 5000); other.buy('b', '2026-01-14', 800); other.buy('c', '2026-01-16', 60)
    other.pay('b1', '2026-02-10', 800)
    expect(await settleCardDebt(other.client, 'h')).toBe(false)
    other.bills([statement('s', 'card', '2026-01-14', 800, [payment('b1', 800, '2026-02-10')])])
    expect(await settleCardDebt(other.client, 'h')).toBe(true)
    expect(other.owed()).toBe(60)
  })

  it('leaves the PayPay Card and cards without statements alone', async () => {
    own.pay('pp', '2026-01-28', 50, 'PAYPAYカ-ド')
    expect(await settleCardDebt(own.client, 'h')).toBe(false)
    const empty = ledger('楽天カード'); empty.pay('b1', '2026-01-27', 100)
    expect(await settleCardDebt(empty.client, 'h')).toBe(false)
  })
})

describe('bills paid to the yen', () => {
  const clear = statement('one', 'card', '2026-01-31', 800, [payment('b1', 800, '2026-02-26'), payment('b2', 300, '2026-03-26')])
  const twin = (id: string) => statement(id, 'card', '2026-04-30', 200, [payment('b3', 200, '2026-05-26')])
  it('takes only pairs that fit nothing else', () => {
    expect(paidBills([clear, twin('two'), twin('three'), statement('open', 'card', '2026-05-31', 70)])).toEqual([{ statementId: 'one', paymentId: 'p-b1', amountJpy: 800 }])
  })
  it('marks them with one button', async () => {
    const own = ledger('楽天カード'); const onChanged = vi.fn()
    render(<PaidBillsOffer householdId="h" client={own.client} settlements={[clear]} onChanged={onChanged} />)
    fireEvent.click(screen.getByRole('button'))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(own.spies.confirmCardPaymentLink).toHaveBeenCalledExactlyOnceWith('h', 'one', 'p-b1')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('1')
  })
})

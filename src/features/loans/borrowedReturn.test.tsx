import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { borrowedReturn } from './borrowedReturn'
import { BorrowedReturnLine, type HoldingsClient } from './BorrowedReturnLine'

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const accounts = [account('bank', '銀行', 'ASSET', 'BANK'), account('broker', '楽天証券', 'ASSET', 'SECURITIES'), account('other', 'SBI証券', 'ASSET', 'SECURITIES'), account('loan', '楽天銀行ローン', 'LIABILITY', 'OTHER'), account('cost', 'その他', 'EXPENSE', 'OTHER')]
const row = (occurredOn: string, debitAccountId: string, creditAccountId: string, amountJpy: number, transactionType = 'TRANSFER') => ({ id: `${occurredOn}${debitAccountId}`, occurredOn, debitAccountId, creditAccountId, amountJpy, transactionType }) as TransactionRowDto
const rows = [
  row('2026-03-23', 'bank', 'loan', 1_000_000),
  row('2026-03-24', 'broker', 'bank', 900_000),
  row('2026-06-30', 'bank', 'broker', 100_000),
  row('2026-07-01', 'cost', 'loan', 12_000, 'EXPENSE'),
  row('2026-10-01', 'cost', 'loan', 13_000, 'EXPENSE'),
  row('2026-10-02', 'loan', 'bank', 40_000),
  row('2026-12-20', 'cost', 'loan', 9_000, 'EXPENSE'),
]
const snapshot = (accountId: string, asOf: string, marketValueJpy: number) => ({ accountId, asOf, marketValueJpy })
const trade = (tradeDate: string | null, settlementDate: string | null = null, accountId = 'broker') => ({ accountId, tradeDate, settlementDate })
const today = '2026-12-25'

describe('borrowedReturn', () => {
  it('takes the interest up to the holdings day off what the securities gained', () => {
    expect(borrowedReturn(rows, accounts, 'loan', [snapshot('broker', '2026-09-01', 700_000), snapshot('broker', '2026-12-01T09:00:00', 860_000)], [trade('2026-03-25')], today)).toEqual({
      kind: 'RESULT', from: '2026-03-24', asOf: '2026-12-01', valueJpy: 860_000, investedJpy: 800_000, gainJpy: 60_000,
      interestJpy: 25_000, lastInterestOn: '2026-10-01', owedJpy: 985_000, netJpy: 35_000, checked: true, withoutValue: [],
    })
  })

  it('can turn a gain into a loss', () => {
    expect(borrowedReturn(rows, accounts, 'loan', [snapshot('broker', '2026-12-01', 810_000)], [], today)).toMatchObject({ gainJpy: 10_000, netJpy: -15_000, checked: false })
  })

  it('gives no figure when it would count missing deposits as profit', () => {
    const holdings = [snapshot('broker', '2026-12-01', 860_000)]
    expect(borrowedReturn(rows, accounts, 'loan', holdings, [trade(null, '2026-01-15'), trade('2026-05-01')], today)).toEqual({ kind: 'DEPOSITS_START_LATE', firstTradeOn: '2026-01-15', firstDepositOn: '2026-03-24' })
    expect(borrowedReturn(rows.filter((item) => item.debitAccountId !== 'broker'), accounts, 'loan', holdings, [], today)).toEqual({ kind: 'NO_DEPOSITS' })
    expect(borrowedReturn(rows, accounts, 'loan', [snapshot('broker', '2027-01-01', 1)], [], today)).toEqual({ kind: 'NO_HOLDINGS' })
  })

  it('names a used securities account whose holdings are unknown', () => {
    expect(borrowedReturn([...rows, row('2026-05-01', 'other', 'bank', 50_000)], accounts, 'loan', [snapshot('broker', '2026-12-01', 860_000)], [trade('2026-03-25')], today)).toMatchObject({ gainJpy: 60_000, withoutValue: ['SBI証券'] })
  })
})

describe('BorrowedReturnLine', () => {
  const show = (listSnapshots: () => Promise<unknown>) => render(<ul><BorrowedReturnLine householdId="h" loan="loan" rows={rows} accounts={accounts} revision={0} securities={{ listSnapshots, queryHistory: async () => ({ events: [], totalsByCurrency: [] }) } as unknown as HoldingsClient} /></ul>)

  it('answers with one figure and shows the sum behind it', async () => {
    show(async () => [snapshot('broker', '2026-12-01', 860_000)])
    expect(await screen.findByText('借りて投資した結果 · 得 +¥35,000')).toBeInTheDocument()
    expect(screen.getByText('+¥60,000')).toBeInTheDocument()
    expect(screen.getByText('−¥25,000')).toBeInTheDocument()
    expect(screen.getByText(/売買の履歴がないため/)).toBeInTheDocument()
  })

  it('says what is missing, and does not hide a failure', async () => {
    const { unmount } = show(async () => [])
    expect(await screen.findByText('証券会社の資産残高ファイルを追加すると計算できます。')).toBeInTheDocument()
    unmount()
    show(async () => { throw new Error('no') })
    expect(await screen.findByText('投資の記録を読み込めませんでした。')).toBeInTheDocument()
  })
})

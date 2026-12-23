import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { groupUncategorised, loadAllRows } from './tidyMerchants'
import { TidyPanel } from './TidyPanel'

const account = (id: string, name: string) => ({ id, name, accountKind: 'EXPENSE', accountSubtype: 'OTHER' }) as unknown as AccountDto
const accounts = [account('h-other-expense', 'その他'), account('food', '食費'), account('daily', '日用品'), account('wear', '衣服・美容')]
let next = 0
const row = (payee: string, amountJpy = 1000, categoryAccountId = 'h-other-expense', transactionType = 'EXPENSE') => ({ id: `t${next += 1}`, occurredOn: '2026-12-01', transactionType, payee, description: null, amountJpy, categoryAccountId, categoryName: '' }) as unknown as TransactionRowDto

describe('groupUncategorised', () => {
  it('groups payments by shop, ignores filed ones, subtracts refunds and suggests known chains', () => {
    const groups = groupUncategorised([row('マルエツ 鹿島田店', 500), row('マルエツ　鹿島田店', 700), row('ユニクロ', 3000), row('ユニクロ', 1000, 'h-other-expense', 'REFUND'), row('ユニクロ', 200), row('謎の店'), row('セリア', 110, 'daily')], accounts)
    expect(groups.map((group) => [group.name, group.transactionIds.length, group.totalJpy, group.suggestion?.categoryAccountId ?? null])).toEqual([
      ['ユニクロ', 3, 2200, 'wear'], ['マルエツ 鹿島田店', 2, 1200, 'food'], ['謎の店', 1, 1000, null],
    ])
  })
  it('merges the branches of a chain but keeps different shops of one mall apart', () => {
    const groups = groupUncategorised([row('マルエツ'), row('マルエツ - 鹿島田店'), row('麦乃 - 麦乃ありか'), row('麦乃'), row('武蔵小杉東急スクエア - 貢茶'), row('武蔵小杉東急スクエア - 謎の店')], accounts)
    expect(groups.map((group) => [group.name, group.transactionIds.length])).toEqual([['マルエツ', 2], ['麦乃', 2], ['武蔵小杉東急スクエア - 貢茶', 1], ['武蔵小杉東急スクエア - 謎の店', 1]])
  })
  it('never suggests the catch-all category itself', () => {
    const history = Array.from({ length: 5 }, () => row('謎の店'))
    expect(groupUncategorised(history, accounts)[0].suggestion).toBeNull()
  })
})

describe('loadAllRows', () => {
  it('reads every page within the ledger page limit', async () => {
    const query = vi.fn(async ({ page }: { page: number }) => ({ items: [row(`p${page}`)], totalPages: 3 }))
    expect((await loadAllRows(query as never, 'h')).map((item) => item.payee)).toEqual(['p1', 'p2', 'p3'])
    expect(query).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 100 }))
  })
})

describe('TidyPanel', () => {
  const setup = (rows: TransactionRowDto[]) => {
    const assign = vi.fn(async (ids: readonly string[]) => ({ updated: ids.length, skipped: 0 }))
    const remember = vi.fn().mockResolvedValue(undefined)
    const loadRows = vi.fn().mockResolvedValueOnce(rows).mockResolvedValue([])
    render(<TidyPanel accounts={accounts} loadRows={loadRows} assign={assign} remember={remember} onChanged={vi.fn()} onClose={vi.fn()} />)
    return { assign, remember }
  }
  it('files every recognised shop in one click and leaves unknown ones', async () => {
    const { assign, remember } = setup([row('マルエツ'), row('マルエツ'), row('セリア'), row('謎の店')])
    fireEvent.click(await screen.findByRole('button', { name: '提案どおりにまとめて整理' }))
    await screen.findByText('整理した取引: 3')
    expect(assign.mock.calls.map((call) => (call as unknown[])[1])).toEqual(['food', 'daily'])
    expect(remember).not.toHaveBeenCalled()
  })
  it('remembers a shop the person filed by hand', async () => {
    const { assign, remember } = setup([row('謎の店')])
    const item = (await screen.findByText('謎の店')).closest('li')!
    expect(within(item).getByRole('button')).toBeDisabled()
    fireEvent.change(within(item).getByRole('combobox'), { target: { value: 'food' } })
    fireEvent.click(within(item).getByRole('button'))
    await waitFor(() => expect(remember).toHaveBeenCalledWith('謎の店', 'food'))
    expect(assign).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('未整理の支払いはありません。')).toBeInTheDocument()
  })
})

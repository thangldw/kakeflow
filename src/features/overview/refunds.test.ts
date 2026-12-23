import { describe, expect, it } from 'vitest'
import type { AccountDto } from '../../platform/types'
import { payment } from './fixtures'
import { findRefunds, REFUND_DONE, REFUND_WAITING } from './refunds'
import { claimNotice, dueStatements } from './statements'

const waiting = (date: string, shop: string, amount: number, tag = REFUND_WAITING) => payment(date, shop, amount, 'family-food', { tags: [tag] })
const refund = (date: string, shop: string, amount: number, to = 'wallet') => payment(date, shop, amount, 'family-food', { transactionType: 'REFUND', debitAccountId: to, creditAccountId: 'family-food' })

describe('findRefunds', () => {
  it('sees the money come back, from the shop or to the same card', () => {
    const [same, other] = findRefunds([waiting('2026-07-01', 'テスト旅行', 9000), waiting('2026-07-02', 'テスト商店', 4000), refund('2026-07-10', 'テスト旅行', 9000, 'card'), refund('2026-07-11', 'TEST PAY', 4000)], '2026-07-20')
    expect(same).toMatchObject({ backOn: '2026-07-10', late: false })
    expect(other).toMatchObject({ backOn: '2026-07-11' })
  })
  it('keeps waiting for a smaller, an earlier or an already used refund, and is late after 30 days', () => {
    const rows = [waiting('2026-06-01', 'テスト商店', 4000, REFUND_DONE), refund('2026-06-05', 'テスト商店', 4000), refund('2026-06-08', 'テスト商店', 500), waiting('2026-06-07', 'テスト商店', 4000)]
    expect(findRefunds(rows, '2026-07-06')[0]).toMatchObject({ backOn: null, partJpy: 500, days: 29, late: false })
    expect(findRefunds(rows, '2026-07-07')[0]).toMatchObject({ late: true })
  })
})

describe('dueStatements', () => {
  const account = (id: string, name: string, accountSubtype: AccountDto['accountSubtype']) => ({ id, name, accountSubtype }) as AccountDto
  const accounts = [account('wallet', 'PayPay', 'WALLET'), account('card', '楽天カード', 'CREDIT_CARD'), account('cash', '現金', 'CASH')]
  const rows = ['2026-04-10', '2026-05-10'].flatMap((date) => ['wallet', 'card', 'cash'].map((id) => payment(date, 'S', 100, 'family-food', { creditAccountId: id, creditAccountName: id })))
  it('waits until each kind of statement can exist', () => {
    const at = (today: string) => dueStatements(rows, accounts, today).map((item) => item.accountId)
    expect(at('2026-07-02')).toEqual([])
    expect(at('2026-07-03')).toEqual(['wallet'])
    expect(at('2026-07-15')).toEqual(['wallet', 'card'])
    expect(dueStatements(rows, accounts, '2026-07-15')[1]).toMatchObject({ month: '2026-06', url: 'https://www.rakuten-card.co.jp/e-navi/' })
  })
  it('stops once the statement is in', () => {
    expect(dueStatements([...rows, payment('2026-06-02', 'S', 1, 'family-food', { creditAccountId: 'card' }), payment('2026-06-02', 'S', 1)], accounts, '2026-07-15')).toEqual([])
  })
  it('speaks up at most twice a month', () => {
    const memory = new Map<string, string>()
    const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value) } }
    const due = dueStatements(rows, accounts, '2026-07-15')
    expect(['2026-07-03', '2026-07-04', '2026-07-15', '2026-07-28', '2026-08-03'].map((day) => claimNotice('h', due, day, store))).toEqual([true, false, true, false, true])
    expect(claimNotice('h', [], '2026-09-03', store)).toBe(false)
  })
})

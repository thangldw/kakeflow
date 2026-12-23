import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { payment, testAccounts } from './fixtures'
import { HomeNotes } from './HomeNotes'
import { REFUND_DONE, REFUND_WAITING } from './refunds'

const card: AccountDto = { ...testAccounts[0], id: 'card', name: '楽天カード', accountKind: 'LIABILITY', accountSubtype: 'CREDIT_CARD' }
const onCard = { creditAccountId: 'card', creditAccountName: '楽天カード' }
function setup(rows: readonly TransactionRowDto[], month = '2026-07', today = '2026-07-20') {
  const actions = { onAddData: vi.fn(), onSearch: vi.fn(), onOpenMonth: vi.fn(), openSite: vi.fn(async () => undefined) }
  const client = { bulkUpdateTransactionMetadata: vi.fn(async () => ({ updatedCount: 1 })) }
  const loadRows = vi.fn(async () => rows)
  const view = render(<HomeNotes householdId="h" month={month} revision={0} accounts={[...testAccounts, card]} client={client} loadRows={loadRows} today={today} {...actions} />)
  return { ...actions, client, loadRows, view }
}
const months = [payment('2026-04-10', 'Super', 10000), payment('2026-05-10', 'Super', 10000), payment('2026-06-10', 'Super', 25000)]

describe('HomeNotes', () => {
  beforeEach(() => localStorage.clear())
  it('tells last month in three lines, once', async () => {
    const { onOpenMonth, view } = setup(months)
    const wrap = await screen.findByRole('region', { name: '月のまとめ' })
    expect([...wrap.querySelectorAll('li')].map((line) => line.textContent)).toEqual(['いつもより多い ¥15,000 合計 ¥25,000', '主な理由: 食費 ¥25,000 (+¥15,000)', '来月の一つだけ: いつもの金額に戻す: 食費 (−¥15,000)'])
    fireEvent.click(screen.getByRole('button', { name: 'この月を見る' }))
    expect(onOpenMonth).toHaveBeenCalledWith('2026-06')
    fireEvent.click(screen.getByRole('button', { name: '読みました' }))
    expect(screen.queryByRole('region', { name: '月のまとめ' })).toBeNull()
    view.unmount()
    const again = setup(months)
    await waitFor(() => expect(again.loadRows).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: '月のまとめ' })).toBeNull()
  })
  it('waits with the summary while a statement is missing and leads to it', async () => {
    const { openSite, onAddData } = setup([...months, payment('2026-04-11', 'S', 100, 'family-food', onCard), payment('2026-05-11', 'S', 100, 'family-food', onCard)])
    fireEvent.click(await screen.findByRole('button', { name: 'サイトを開く' }))
    expect(openSite).toHaveBeenCalledWith('https://www.rakuten-card.co.jp/e-navi/')
    fireEvent.click(screen.getByRole('button', { name: 'データを追加' }))
    expect(onAddData).toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: '月のまとめ' })).toBeNull()
  })
  it('closes a refund that came back', async () => {
    const { client } = setup([payment('2026-07-01', 'テスト旅行', 9000, 'family-food', { tags: [REFUND_WAITING] }), payment('2026-07-10', 'テスト旅行', 9000, 'family-food', { transactionType: 'REFUND' })])
    fireEvent.click(await screen.findByRole('button', { name: '完了' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: '返金を待っているお金' })).toBeNull())
    expect(client.bulkUpdateTransactionMetadata).toHaveBeenCalledWith(expect.objectContaining({ addTags: [REFUND_DONE], removeTags: [REFUND_WAITING] }))
  })
  it('may open exactly the sites the app names', () => {
    const allowed = (JSON.parse(readFileSync('src-tauri/capabilities/default.json', 'utf8')) as { permissions: (string | { allow: { url: string }[] })[] }).permissions.flatMap((item) => typeof item === 'string' ? [] : item.allow.map((entry) => entry.url.replace('*', '')))
    const named = [...readFileSync('src/features/overview/statements.ts', 'utf8').matchAll(/url: '(https:[^']+)'/g)].map((match) => match[1])
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((url) => !allowed.some((prefix) => url.startsWith(prefix)))).toEqual([])
  })
})
